import { savePack } from '../db';
import { asOwnCopy } from '../packs';
import type { Pack } from '../types';
import { pullPack } from './remote';
import { parseGalleryPack, parseRemotePack, type GalleryPack } from './rows';
import { getClient } from './supabase';

/**
 * The gallery: packs other hosts have made public. Like the rest of sync it talks to
 * Supabase only for a signed-in host, and only when they open the gallery or copy a
 * pack from it; never during a game.
 */

/** A pack in the gallery, with whether it is the signed-in host's own */
export type ListedPack = GalleryPack & { mine: boolean };

/** Every public pack, newest first; the host's own are marked. */
export async function listPublicPacks(): Promise<ListedPack[]> {
  const client = await getClient();
  const [{ data, error }, session] = await Promise.all([
    client.rpc('public_packs'),
    client.auth.getSession(),
  ]);
  if (error) throw new Error(error.message);
  const me = session.data.session?.user.id;
  const rows: unknown[] = Array.isArray(data) ? data : [];
  return rows
    .map(parseGalleryPack)
    .filter((pack) => pack !== null)
    .map((pack) => ({ ...pack, mine: pack.owner === me }));
}

/**
 * Copies a public pack into this browser as the host's own private pack, pictures and
 * all. The copy is separate from the original from then on. Returns the new pack.
 */
export async function copyPublicPack(entry: GalleryPack): Promise<Pack> {
  const client = await getClient();
  const { data, error } = await client.rpc('public_pack', { p_id: entry.id });
  if (error) throw new Error(error.message);
  const remote = parseRemotePack({
    id: entry.id,
    name: entry.name,
    category: entry.category,
    updated_at: entry.updatedAt,
    rounds: data,
  });
  // Empty means it was made private or deleted since the list was read.
  if (!remote || remote.rounds.length === 0) {
    throw new Error('This pack is no longer public.');
  }
  // The pictures are in the owner's folder; a public pack's are open to signed-in hosts.
  const pack = asOwnCopy(await pullPack(client, entry.owner, remote, new Map()));
  await savePack(pack);
  return pack;
}
