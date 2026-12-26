import type { SupabaseClient } from '@supabase/supabase-js';
import type { Settings } from '../../game/types';
import type { Pack, Round } from '../types';
import { parseRemotePack, type RemotePack, type RemoteRound } from './rows';

const BUCKET = 'pack-images';
/** A file nobody refers to is kept this long, in case a device is still sending the pack it belongs to */
const UNUSED_GRACE_MS = 24 * 60 * 60 * 1000;
const PAGE = 1000;

const hashes = new WeakMap<Blob, string>();

/** SHA-256 of a picture, as hex. It names the file on the server, so the same picture is stored once. */
export async function hashOf(blob: Blob): Promise<string> {
  const known = hashes.get(blob);
  if (known) return known;
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const hash = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  hashes.set(blob, hash);
  return hash;
}

function check(error: { message: string } | null): void {
  if (error) throw new Error(error.message);
}

/** Every pack of the signed-in person. */
export async function fetchPacks(client: SupabaseClient): Promise<RemotePack[]> {
  const { data, error } = await client
    .from('packs')
    .select(
      'id, name, category, updated_at, is_public, rounds (id, position, answer, description, image, source_image, source_area)',
    );
  check(error);
  return (data ?? []).map(parseRemotePack).filter((pack) => pack !== null);
}

async function upload(client: SupabaseClient, userId: string, blob: Blob): Promise<string> {
  const hash = await hashOf(blob);
  const { error } = await client.storage
    .from(BUCKET)
    .upload(`${userId}/${hash}`, blob, { contentType: blob.type || 'image/jpeg', upsert: false });
  // Already there from an earlier run or another pack: that is what was wanted.
  if (error && !/exist|duplicate/i.test(error.message)) throw new Error(error.message);
  return hash;
}

/** Sends a pack: first any pictures the server does not have yet, then the pack itself. */
export async function pushPack(
  client: SupabaseClient,
  userId: string,
  pack: Pack,
  onServer: Set<string>,
): Promise<void> {
  const send = async (blob: Blob) => {
    const hash = await hashOf(blob);
    if (!onServer.has(hash)) {
      await upload(client, userId, blob);
      onServer.add(hash);
    }
    return hash;
  };
  const rounds: RemoteRound[] = [];
  for (const round of pack.rounds) {
    rounds.push({
      id: round.id,
      answer: round.answer,
      description: round.description,
      image: await send(round.image),
      ...(round.source
        ? { source: { image: await send(round.source.image), area: round.source.area } }
        : {}),
    });
  }
  // One call saves the pack and replaces its rounds together.
  const { error } = await client.rpc('save_pack', {
    p_id: pack.id,
    p_name: pack.name,
    p_category: pack.category,
    p_updated_at: pack.updatedAt ?? 0,
    p_rounds: rounds,
    p_is_public: pack.isPublic === true,
  });
  check(error);
}

/** Builds a pack from the server's copy, fetching only the pictures this browser does not have. */
export async function pullPack(
  client: SupabaseClient,
  userId: string,
  remote: RemotePack,
  have: Map<string, Blob>,
): Promise<Pack> {
  const fetch = async (hash: string) => {
    const local = have.get(hash);
    if (local) return local;
    const { data, error } = await client.storage.from(BUCKET).download(`${userId}/${hash}`);
    if (error || !data) throw new Error(error?.message ?? 'A picture is missing');
    hashes.set(data, hash);
    have.set(hash, data);
    return data;
  };
  const rounds: Round[] = [];
  for (const round of remote.rounds) {
    rounds.push({
      id: round.id,
      answer: round.answer,
      description: round.description,
      image: await fetch(round.image),
      ...(round.source
        ? { source: { image: await fetch(round.source.image), area: round.source.area } }
        : {}),
    });
  }
  return {
    id: remote.id,
    name: remote.name,
    category: remote.category,
    rounds,
    updatedAt: remote.updatedAt,
    ...(remote.isPublic ? { isPublic: true } : {}),
  };
}

/** Deletes a pack from the server. The database removes its rounds with it. */
export async function removePack(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.from('packs').delete().eq('id', id);
  check(error);
}

/** Removes picture files no pack refers to any more, once they are older than the grace time. */
export async function removeUnused(
  client: SupabaseClient,
  userId: string,
  used: Set<string>,
  now: number,
): Promise<void> {
  const unused: string[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await client.storage.from(BUCKET).list(userId, { limit: PAGE, offset });
    check(error);
    for (const file of data ?? []) {
      // A file with no date is left alone: its age cannot be judged.
      const age = file.created_at ? now - new Date(file.created_at).getTime() : 0;
      if (!used.has(file.name) && age > UNUSED_GRACE_MS) unused.push(`${userId}/${file.name}`);
    }
    if (!data || data.length < PAGE) break;
  }
  if (unused.length > 0) check((await client.storage.from(BUCKET).remove(unused)).error);
}

export async function fetchSettings(
  client: SupabaseClient,
): Promise<{ value: unknown; updatedAt: number } | null> {
  const { data, error } = await client.from('settings').select('value, updated_at').maybeSingle();
  check(error);
  return data && typeof data.updated_at === 'number'
    ? { value: data.value, updatedAt: data.updated_at }
    : null;
}

export async function pushSettings(
  client: SupabaseClient,
  userId: string,
  settings: Settings,
  at: number,
): Promise<void> {
  const { error } = await client
    .from('settings')
    .upsert({ owner: userId, value: settings, updated_at: at });
  check(error);
}
