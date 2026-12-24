import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LiveGame } from './live';

// A stand-in for Supabase: it records what would be saved and never touches the network.
const saved: Record<string, unknown>[] = [];
const account = { email: 'host@example.com' as string | null, failing: false };

vi.mock('./supabase', () => ({
  syncConfigured: true,
  getClient: async () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
    from: () => ({
      upsert: async (row: Record<string, unknown>) => {
        if (account.failing) return { error: { message: 'down' } };
        saved.push(row);
        return { error: null };
      },
    }),
  }),
}));
vi.mock('./run', () => ({
  syncStore: { get: () => ({ email: account.email }), subscribe: () => () => undefined },
}));

const live: LiveGame = {
  packId: 'pack',
  packUpdatedAt: 7,
  order: [2, 0, 1],
  roundIndex: 0,
  finished: false,
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

async function load(online = true) {
  vi.resetModules();
  vi.stubGlobal('navigator', { onLine: online });
  vi.stubGlobal('window', { addEventListener: () => undefined });
  return (await import('./liveRemote')).publishLive;
}

beforeEach(() => {
  saved.length = 0;
  account.email = 'host@example.com';
  account.failing = false;
});

describe('publishLive', () => {
  it('saves the position once per image, not once per move', async () => {
    const publish = await load();
    publish(live);
    await settle();
    // A tile uncovered or points scored: the same position again.
    publish({ ...live });
    publish({ ...live });
    await settle();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ owner: 'me', pack_id: 'pack', round_index: 0 });

    publish({ ...live, roundIndex: 1 });
    await settle();
    expect(saved).toHaveLength(2);
    expect(saved[1]).toMatchObject({ round_index: 1 });
  });

  it('carries nothing but the position', async () => {
    const publish = await load();
    publish(live);
    await settle();
    expect(Object.keys(saved[0] ?? {}).sort()).toEqual([
      'finished',
      'owner',
      'pack_id',
      'pack_updated_at',
      'play_order',
      'round_index',
      'updated_at',
    ]);
  });

  it('saves an empty row when the game ends', async () => {
    const publish = await load();
    publish(live);
    await settle();
    publish(null);
    await settle();
    expect(saved[1]).toMatchObject({ pack_id: null, play_order: null, round_index: null });
  });

  it('sends nothing when signed out', async () => {
    account.email = null;
    const publish = await load();
    publish(live);
    await settle();
    expect(saved).toHaveLength(0);
  });

  it('sends nothing when offline', async () => {
    const publish = await load(false);
    publish(live);
    await settle();
    expect(saved).toHaveLength(0);
  });

  it('carries on when saving fails, and sends the position the next time it changes', async () => {
    const publish = await load();
    account.failing = true;
    expect(() => publish(live)).not.toThrow();
    await settle();
    expect(saved).toHaveLength(0);

    account.failing = false;
    publish({ ...live, roundIndex: 1 });
    await settle();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ round_index: 1 });
  });
});
