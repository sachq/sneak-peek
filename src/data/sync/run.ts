import {
  forgetDeleted,
  forgetSynced,
  getPack,
  listDeleted,
  listPacks,
  listSynced,
  putFromSync,
  rememberSynced,
  removeFromSync,
} from '../db';
import { loadSettings, settingsSavedAt, storeSettingsFromSync } from '../settings';
import { planSettings, planSync } from './plan';
import {
  fetchPacks,
  fetchSettings,
  hashOf,
  pullPack,
  pushPack,
  pushSettings,
  removePack,
  removeUnused,
} from './remote';
import { usedImages } from './rows';
import { localChange, packsReplaced, settingsReplaced } from './signal';
import { getClient, syncConfigured } from './supabase';

export interface SyncState {
  /** The signed-in person's email, or null when signed out */
  email: string | null;
  status: 'idle' | 'syncing' | 'offline' | 'error';
  /** When the last sync finished, in milliseconds */
  lastSynced: number | null;
  /** Why the last sync failed, when it did */
  problem: string | null;
  /** How far the sync now running has got, in packs; null when it has nothing to copy */
  progress: { done: number; total: number } | null;
}

/** How long to wait after an edit before syncing, so typing does not sync on every key */
const SETTLE_MS = 3000;
const LAST_SYNCED_KEY = 'sneak-peek:last-synced';

function readLastSynced(): number | null {
  try {
    return Number(localStorage.getItem(LAST_SYNCED_KEY)) || null;
  } catch {
    return null;
  }
}

let state: SyncState = {
  email: null,
  status: 'idle',
  lastSynced: readLastSynced(),
  problem: null,
  progress: null,
};
const listeners = new Set<() => void>();

function set(patch: Partial<SyncState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

/** The sync state, in the shape React's useSyncExternalStore wants. */
export const syncStore = {
  get: () => state,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

let running = false;
let again = false;
let paused = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** One pass: compare both sides, then copy whatever is newer each way. */
async function syncOnce(): Promise<void> {
  const client = await getClient();
  const { data } = await client.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return;

  const [remote, local, markers, synced] = await Promise.all([
    fetchPacks(client),
    listPacks(),
    listDeleted(),
    listSynced(userId),
  ]);
  const plan = planSync(
    local.map((pack) => ({ id: pack.id, updatedAt: pack.updatedAt ?? 0 })),
    remote,
    markers,
    synced,
  );
  // Told to the screens as it goes, so a first sync on a new device shows it is working.
  const total =
    plan.pull.length + plan.deleteLocal.length + plan.push.length + plan.deleteRemote.length;
  let done = 0;
  const step = () => set({ progress: { done: (done += 1), total } });
  if (total > 0) set({ progress: { done, total } });

  const mine = new Map(local.map((pack) => [pack.id, pack]));
  const theirs = new Map(remote.map((pack) => [pack.id, pack]));
  const onServer = usedImages(remote);
  const replaced: string[] = [];
  // Notes that this browser's copy of a pack, as saved at that time, is on the server.
  const remember = (id: string, updatedAt: number) =>
    rememberSynced({ id, owner: userId, updatedAt });

  // A pack edited here while this pass was running is left for the next pass.
  const unchanged = async (id: string) =>
    (await getPack(id))?.updatedAt === mine.get(id)?.updatedAt;

  for (const id of plan.pull) {
    const source = theirs.get(id);
    if (!source) {
      step();
      continue;
    }
    // Pictures this browser already has are not fetched again.
    const have = new Map<string, Blob>();
    for (const round of mine.get(id)?.rounds ?? []) {
      have.set(await hashOf(round.image), round.image);
      if (round.source) have.set(await hashOf(round.source.image), round.source.image);
    }
    const pack = await pullPack(client, userId, source, have);
    if (await unchanged(id)) {
      await putFromSync(pack);
      await remember(id, source.updatedAt);
      replaced.push(id);
      // Each pack shows up in the lists as it arrives, not all at the end.
      packsReplaced.emit([id]);
    }
    step();
  }
  for (const id of plan.deleteLocal) {
    if (await unchanged(id)) {
      await removeFromSync(id);
      replaced.push(id);
    }
    step();
  }
  for (const id of plan.push) {
    const pack = mine.get(id);
    if (pack) {
      await pushPack(client, userId, pack, onServer);
      await remember(id, pack.updatedAt ?? 0);
    }
    step();
  }
  for (const id of plan.deleteRemote) {
    await removePack(client, id);
    await forgetDeleted(id);
    step();
  }
  for (const id of plan.forget) await forgetDeleted(id);

  // Packs already the same on both sides are on the server too.
  const known = new Map(synced.map((record) => [record.id, record.updatedAt]));
  for (const pack of local) {
    const at = pack.updatedAt ?? 0;
    if (theirs.get(pack.id)?.updatedAt === at && known.get(pack.id) !== at) {
      await remember(pack.id, at);
    }
  }
  // A record of a pack that is no longer in this browser has done its job.
  for (const record of synced) {
    if (!mine.has(record.id) && !plan.pull.includes(record.id)) await forgetSynced(record.id);
  }
  if (replaced.length > 0) packsReplaced.emit(replaced);

  const remoteSettings = await fetchSettings(client);
  const savedAt = settingsSavedAt();
  const settingsPlan = planSettings(savedAt, remoteSettings?.updatedAt ?? null);
  if (settingsPlan === 'push') {
    await pushSettings(client, userId, loadSettings(), savedAt);
  } else if (settingsPlan === 'pull' && remoteSettings) {
    storeSettingsFromSync(remoteSettings.value, remoteSettings.updatedAt);
    settingsReplaced.emit();
  }

  // Tidying up is best effort: a failure here must not fail the sync.
  if (plan.push.length + plan.deleteRemote.length > 0) {
    const after = await fetchPacks(client);
    await removeUnused(client, userId, usedImages(after), Date.now()).catch(() => undefined);
  }
}

/** Syncs now if someone is signed in. Safe to call at any time; runs never overlap. */
export function syncNow(): void {
  if (!syncConfigured || !state.email || paused) return;
  if (running) {
    again = true;
    return;
  }
  if (!navigator.onLine) {
    set({ status: 'offline' });
    return;
  }
  running = true;
  set({ status: 'syncing', problem: null, progress: null });
  syncOnce()
    .then(
      () => {
        const lastSynced = Date.now();
        try {
          localStorage.setItem(LAST_SYNCED_KEY, String(lastSynced));
        } catch {
          // Only the "last synced" line is lost.
        }
        set({ status: 'idle', lastSynced, progress: null });
      },
      (error: unknown) => {
        set({
          progress: null,
          status: navigator.onLine ? 'error' : 'offline',
          problem: error instanceof Error ? error.message : 'Unknown error',
        });
      },
    )
    .then(() => {
      running = false;
      if (again) {
        again = false;
        syncNow();
      }
    });
}

function syncSoon(): void {
  clearTimeout(timer);
  timer = setTimeout(syncNow, SETTLE_MS);
}

/** Holds sync back while a game is being played, so playing never uses the network. */
export function pauseSync(on: boolean): void {
  paused = on;
  if (!on) syncSoon();
}

/** Starts watching for sign-in, edits and the connection coming back. Call once. */
export function startSync(): void {
  if (!syncConfigured) return;
  void getClient().then((client) => {
    client.auth.onAuthStateChange((_event, session) => {
      const email = session?.user.email ?? null;
      const changed = email !== state.email;
      set({ email, ...(email ? {} : { status: 'idle', problem: null }) });
      // Outside the callback: Supabase must not be called again from inside it.
      if (email && changed) setTimeout(syncNow, 0);
    });
  });
  localChange.on(syncSoon);
  window.addEventListener('online', syncNow);
}

/**
 * Sends the host to Google to sign in; they come back to the home page signed in.
 * Returns why it could not start, or null when the browser is on its way to Google.
 */
export async function signInWithGoogle(): Promise<string | null> {
  try {
    const client = await getClient();
    const { error } = await client.auth.signInWithOAuth({
      provider: 'google',
      // No trailing slash: Supabase returns here only if the address matches its allowed
      // list exactly, and otherwise falls back to the hosted site.
      options: { redirectTo: window.location.origin },
    });
    return error ? error.message : null;
  } catch {
    return 'The sign-in service could not be reached.';
  }
}

/** Signs out of this browser. Packs stay here; they just stop syncing. */
export async function signOut(): Promise<void> {
  const client = await getClient();
  await client.auth.signOut({ scope: 'local' });
}
