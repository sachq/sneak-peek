import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Pack } from './types';

const pack = (id: string): Pack => ({ id, name: id, category: 'Test', rounds: [] });

describe('pack storage', () => {
  let store: typeof import('./db');

  beforeAll(async () => {
    // A database as it was before sync: no save times, no delete markers.
    const old = new Dexie('sneak-peek');
    old.version(1).stores({ packs: 'id' });
    await old.table('packs').put(pack('old'));
    old.close();
    store = await import('./db');
  });

  it('gives packs from before the upgrade a save time', async () => {
    const found = await store.getPack('old');
    expect(found?.name).toBe('old');
    expect(found?.updatedAt).toBeGreaterThan(0);
  });

  it('stamps every save with the time', async () => {
    const before = Date.now();
    await store.savePack({ ...pack('a'), updatedAt: 1 });
    expect((await store.getPack('a'))?.updatedAt).toBeGreaterThanOrEqual(before);
  });

  it('leaves a marker when a pack is deleted, and clears it when saved again', async () => {
    await store.savePack(pack('b'));
    await store.deletePack('b');
    expect(await store.getPack('b')).toBeUndefined();
    expect((await store.listDeleted()).map((marker) => marker.id)).toEqual(['b']);
    await store.savePack(pack('b'));
    expect(await store.listDeleted()).toEqual([]);
  });

  it('keeps the save time of a pack that came from sync', async () => {
    await store.putFromSync({ ...pack('c'), updatedAt: 42 });
    expect((await store.getPack('c'))?.updatedAt).toBe(42);
    await store.removeFromSync('c');
    expect(await store.listDeleted()).toEqual([]);
  });

  it('remembers which packs were seen on the server, for each account apart', async () => {
    await store.rememberSynced({ id: 'd', owner: 'me', updatedAt: 7 });
    await store.rememberSynced({ id: 'e', owner: 'someone else', updatedAt: 7 });
    expect(await store.listSynced('me')).toEqual([{ id: 'd', owner: 'me', updatedAt: 7 }]);
    await store.forgetSynced('d');
    expect(await store.listSynced('me')).toEqual([]);
  });

  it('drops that record with a pack removed by sync', async () => {
    await store.putFromSync({ ...pack('f'), updatedAt: 3 });
    await store.rememberSynced({ id: 'f', owner: 'me', updatedAt: 3 });
    await store.removeFromSync('f');
    expect(await store.listSynced('me')).toEqual([]);
  });
});
