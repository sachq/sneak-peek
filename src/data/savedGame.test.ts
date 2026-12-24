import { describe, expect, it } from 'vitest';
import { gameReducer } from '../game/reducer';
import type { GameAction, GameState } from '../game/types';
import { parseGameState } from './savedGame';
import { DEFAULT_SETTINGS } from './settings';

const NOW = 1_000_000;
const play = (...actions: GameAction[]): GameState => {
  const start: GameAction = { type: 'START_GAME', packId: 'pack', settings: DEFAULT_SETTINGS, order: [1, 0, 2], now: NOW };
  const state = [start, ...actions].reduce(gameReducer, null);
  if (!state) throw new Error('No game running');
  return state;
};
const throughStorage = (state: unknown): unknown => JSON.parse(JSON.stringify(state));

const midGame = play(
  { type: 'PICK_TILE', index: 3 },
  { type: 'GUESS_WRONG' },
  { type: 'PAUSE', now: NOW + 5_000 },
  { type: 'PICK_TILE', index: 4 },
);

const threeTeams = [
  {
    type: 'START_GAME',
    packId: 'pack',
    settings: { ...DEFAULT_SETTINGS, teamNames: { A: 'Red', B: 'Blue', C: 'Green' } },
    order: [0, 1],
    now: NOW,
  },
  { type: 'PICK_TILE', index: 0 },
  { type: 'GUESS_WRONG' },
  { type: 'PICK_TILE', index: 1 },
  { type: 'GUESS_WRONG' },
  { type: 'PICK_TILE', index: 2 },
  { type: 'GUESS_CORRECT' },
].reduce<GameState | null>((state, action) => gameReducer(state, action as GameAction), null);

describe('parseGameState', () => {
  it('restores a three-team game exactly', () => {
    expect(threeTeams?.scores).toEqual({ A: 0, B: 0, C: 22 });
    expect(parseGameState(throughStorage(threeTeams))).toEqual(threeTeams);
  });

  it('rejects a three-team game with a score missing', () => {
    const saved = throughStorage(threeTeams) as { scores: Record<string, number> };
    delete saved.scores.C;
    expect(parseGameState(saved)).toBeNull();
  });

  it.each([
    ['a new game', play()],
    ['a paused game with undo history', midGame],
    ['a finished round', play({ type: 'PICK_TILE', index: 0 }, { type: 'GUESS_CORRECT' })],
    ['a round revealed for no points', play({ type: 'REVEAL_ANSWER' })],
    ['a timed-out game', play({ type: 'TIMER_EXPIRED', now: NOW + 60_000 })],
  ])('restores %s exactly', (_, state) => {
    expect(parseGameState(throughStorage(state))).toEqual(state);
  });

  it('keeps undo working after a restore', () => {
    const restored = parseGameState(throughStorage(midGame));
    const undone = gameReducer(restored, { type: 'UNDO' });
    expect(undone).toEqual(gameReducer(midGame, { type: 'UNDO' }));
  });

  it('rejects anything that is not a game', () => {
    for (const value of [null, undefined, 'x', 7, [], {}]) expect(parseGameState(value)).toBeNull();
  });

  it.each([
    ['packId', 7],
    ['roundIndex', -1],
    ['roundIndex', 1.5],
    ['revealed', [true, false]],
    ['revealed', Array(25).fill('no')],
    ['turn', 'C'],
    ['startingTeam', null],
    ['scores', { A: 1 }],
    ['scores', { A: '1', B: 0 }],
    ['phase', 'paused'],
    ['deadline', 'soon'],
    ['pausedMs', undefined],
    ['timeExpired', 0],
    ['roundResult', { winner: 'C', points: 1 }],
    ['roundResult', undefined],
    ['settings', null],
    ['order', null],
    ['order', []],
    ['order', [0, 0, 1]],
    ['order', [0, -1]],
    ['roundIndex', 3],
    ['history', null],
    ['history', [{}]],
  ])('rejects a game with a bad %s', (field, bad) => {
    const saved = { ...(throughStorage(midGame) as object), [field]: bad };
    expect(parseGameState(saved)).toBeNull();
  });

  it('rejects a board that does not match the grid size', () => {
    const saved = throughStorage(midGame) as { settings: { gridSize: number } };
    saved.settings.gridSize = 3;
    expect(parseGameState(saved)).toBeNull();
  });
});
