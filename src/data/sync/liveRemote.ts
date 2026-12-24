import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { liveKey, liveRow, parseLive, type LiveGame } from './live';
import { syncStore } from './run';
import { getClient, syncConfigured } from './supabase';

const TABLE = 'live_games';
const COLUMNS = 'pack_id, pack_updated_at, play_order, round_index, finished, updated_at';

async function ownerOf(client: SupabaseClient): Promise<string | null> {
  const { data } = await client.auth.getSession();
  return data.session?.user.id ?? null;
}

let latest: LiveGame | null = null;
/** Key of what the server was last told; undefined until something has been sent */
let sentKey: string | undefined;
let sending = false;
let listening = false;

async function flush(): Promise<void> {
  if (!syncConfigured || !syncStore.get().email || !navigator.onLine || sending) return;
  const key = liveKey(latest);
  if (key === sentKey) return;
  sending = true;
  let sent = false;
  try {
    const client = await getClient();
    const owner = await ownerOf(client);
    if (owner) {
      const { error } = await client.from(TABLE).upsert({ owner, ...liveRow(latest, Date.now()) });
      sent = !error;
    }
  } catch {
    // Best effort: the game carries on whether or not another device can follow it.
  }
  sending = false;
  if (sent) sentKey = key;
  // The game moved on while this was being sent.
  if (sent && liveKey(latest) !== key) void flush();
}

/**
 * Tells the host's other devices where the game has got to, or (with null) that no game
 * is on. It does nothing when signed out or offline, never fails, and the game never
 * waits for it. Uncovering a tile or scoring sends nothing: only a change of image does.
 */
export function publishLive(live: LiveGame | null): void {
  latest = live;
  if (!syncConfigured) return;
  if (!listening) {
    listening = true;
    // Catch up once the connection is back or the sign-in has loaded.
    window.addEventListener('online', () => void flush());
    syncStore.subscribe(() => void flush());
  }
  void flush();
}

/**
 * Follows the game the signed-in host is playing on another device. `onChange` is told
 * the position now and after every change, or null when no game is on. Returns a function
 * that stops watching.
 */
export function watchLive(onChange: (live: LiveGame | null) => void): () => void {
  let stopped = false;
  let client: SupabaseClient | null = null;
  let channel: RealtimeChannel | null = null;

  const read = async () => {
    if (!client || stopped) return;
    try {
      const { data, error } = await client.from(TABLE).select(COLUMNS).maybeSingle();
      if (!stopped && !error) onChange(parseLive(data, Date.now()));
    } catch {
      // Offline: the last position stays on screen until the connection is back.
    }
  };
  // A phone that was asleep, or offline, may have missed changes.
  const catchUp = () => {
    if (document.visibilityState === 'visible') void read();
  };

  void (async () => {
    client = await getClient();
    const owner = await ownerOf(client);
    if (!owner || stopped) return;
    void read();
    channel = client
      .channel(`live-game:${owner}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: TABLE, filter: `owner=eq.${owner}` },
        // The row is read again rather than taken from the message, so it is checked one way.
        () => void read(),
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void read();
      });
    document.addEventListener('visibilitychange', catchUp);
    window.addEventListener('online', catchUp);
  })().catch(() => undefined);

  return () => {
    stopped = true;
    document.removeEventListener('visibilitychange', catchUp);
    window.removeEventListener('online', catchUp);
    if (client && channel) void client.removeChannel(channel);
  };
}
