import Dexie, { type EntityTable } from 'dexie';
import { normalisePack } from './packs';
import { localChange } from './sync/signal';
import type { Pack } from './types';

/** A pack deleted here, remembered so that sync can delete it elsewhere too */
export interface DeletedPack {
  id: string;
  deletedAt: number;
}

/** A pack known to be on the server, and the save time of the copy that matched it */
export interface SyncedPack {
  id: string;
  /** Whose account it was synced with; records of another account are ignored */
  owner: string;
  updatedAt: number;
}

const db = new Dexie('sneak-peek') as Dexie & {
  packs: EntityTable<Pack, 'id'>;
  deleted: EntityTable<DeletedPack, 'id'>;
  synced: EntityTable<SyncedPack, 'id'>;
};
db.version(1).stores({ packs: 'id' });
// Packs made before sync existed count as saved at the moment of the upgrade.
db.version(2)
  .stores({ packs: 'id', deleted: 'id' })
  .upgrade((tx) => {
    const now = Date.now();
    return tx
      .table('packs')
      .toCollection()
      .modify((pack: Pack) => {
        pack.updatedAt ??= now;
      });
  });

// The server keeps no trace of a deleted pack, so this browser remembers which packs
// it has seen there: one that is then missing from the server was deleted elsewhere.
db.version(3).stores({ packs: 'id', deleted: 'id', synced: 'id' });

export async function listPacks(): Promise<Pack[]> {
  const packs = (await db.packs.toArray()).map(normalisePack);
  return packs.sort((a, b) => a.name.localeCompare(b.name));
}

export const getPack = async (id: string): Promise<Pack | undefined> => {
  const pack = await db.packs.get(id);
  return pack && normalisePack(pack);
};

export async function savePack(pack: Pack): Promise<void> {
  await db.transaction('rw', db.packs, db.deleted, async () => {
    await db.packs.put({ ...pack, updatedAt: Date.now() });
    await db.deleted.delete(pack.id);
  });
  localChange.emit();
}

export async function deletePack(id: string): Promise<void> {
  await db.transaction('rw', db.packs, db.deleted, async () => {
    await db.packs.delete(id);
    await db.deleted.put({ id, deletedAt: Date.now() });
  });
  localChange.emit();
}

/* For sync only: these write what came from the other side as it is, without
   stamping a new time or telling sync to run again. */

export const listDeleted = (): Promise<DeletedPack[]> => db.deleted.toArray();

export const forgetDeleted = (id: string): Promise<void> => db.deleted.delete(id);

/** Stores a pack that came from sync, keeping the time it was saved elsewhere. */
export async function putFromSync(pack: Pack): Promise<void> {
  await db.transaction('rw', db.packs, db.deleted, async () => {
    await db.packs.put(pack);
    await db.deleted.delete(pack.id);
  });
}

/** Removes a pack that was deleted on another device. */
export async function removeFromSync(id: string): Promise<void> {
  await db.transaction('rw', db.packs, db.synced, async () => {
    await db.packs.delete(id);
    await db.synced.delete(id);
  });
}

/** The packs this browser has seen on the server for this account. */
export const listSynced = async (owner: string): Promise<SyncedPack[]> =>
  (await db.synced.toArray()).filter((record) => record.owner === owner);

export const rememberSynced = async (record: SyncedPack): Promise<void> => {
  await db.synced.put(record);
};

export const forgetSynced = (id: string): Promise<void> => db.synced.delete(id);
