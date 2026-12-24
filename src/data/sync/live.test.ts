import { describe, expect, it } from 'vitest';
import { gameReducer } from '../../game/reducer';
import type { GameState } from '../../game/types';
import { DEFAULT_SETTINGS } from '../settings';
import { LIVE_MAX_AGE_MS, liveKey, liveOf, liveRow, parseLive, type LiveGame } from './live';

const NOW = 1_000_000_000;

function game(): GameState {
  const state = gameReducer(null, {
    type: 'START_GAME',
    packId: 'pack',
    settings: DEFAULT_SETTINGS,
    order: [2, 0, 1],
    now: NOW,
  });
  if (!state) throw new Error('No game running');
  return state;
}

const live: LiveGame = {
  packId: 'pack',
  packUpdatedAt: 7,
  order: [2, 0, 1],
  roundIndex: 1,
  finished: false,
};

describe('liveOf', () => {
  it('keeps only where the game has got to', () => {
    expect(liveOf(game(), 7)).toEqual({ ...live, roundIndex: 0 });
  });

  it('says a game that is over is finished', () => {
    expect(liveOf({ ...game(), phase: 'gameOver' }, 7).finished).toBe(true);
  });

  it('treats a pack with no save time as saved at 0', () => {
    expect(liveOf(game(), undefined).packUpdatedAt).toBe(0);
  });
});

describe('liveKey', () => {
  it('does not change when a tile is uncovered or points are scored', () => {
    const before = game();
    const after = gameReducer(before, { type: 'PICK_TILE', index: 0 });
    if (!after) throw new Error('No game running');
    expect(after).not.toBe(before);
    expect(liveKey(liveOf(after, 7))).toBe(liveKey(liveOf(before, 7)));
  });

  it('changes with the image in play, the end of the game, the order and the pack', () => {
    const key = liveKey(live);
    expect(liveKey({ ...live, roundIndex: 2 })).not.toBe(key);
    expect(liveKey({ ...live, finished: true })).not.toBe(key);
    expect(liveKey({ ...live, order: [0, 1, 2] })).not.toBe(key);
    expect(liveKey({ ...live, packUpdatedAt: 8 })).not.toBe(key);
    expect(liveKey({ ...live, packId: 'other' })).not.toBe(key);
  });

  it('is empty when no game is on', () => {
    expect(liveKey(null)).toBe('');
  });
});

describe('liveRow and parseLive', () => {
  it('reads back what was saved', () => {
    expect(parseLive(liveRow(live, NOW), NOW)).toEqual(live);
  });

  it('reads an emptied row as no game', () => {
    expect(parseLive(liveRow(null, NOW), NOW)).toBeNull();
  });

  it('drops a position nobody has updated for a day', () => {
    const row = liveRow(live, NOW);
    expect(parseLive(row, NOW + LIVE_MAX_AGE_MS)).toEqual(live);
    expect(parseLive(row, NOW + LIVE_MAX_AGE_MS + 1)).toBeNull();
  });

  it('refuses a row that is not a valid position', () => {
    const row = liveRow(live, NOW);
    for (const bad of [
      null,
      'row',
      { ...row, pack_id: 5 },
      { ...row, pack_updated_at: null },
      { ...row, play_order: [] },
      { ...row, play_order: [0, 0, 1] },
      { ...row, play_order: [0, -1] },
      { ...row, play_order: '2,0,1' },
      { ...row, round_index: 3 },
      { ...row, round_index: 0.5 },
      { ...row, finished: 'no' },
      { ...row, updated_at: 'now' },
    ]) {
      expect(parseLive(bad, NOW)).toBeNull();
    }
  });
});
