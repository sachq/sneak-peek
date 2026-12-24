import { describe, expect, it } from 'vitest';
import { gameReducer, leadingTeam } from './reducer';
import type { GameAction, GameState, Phase, Settings } from './types';

const NOW = 1_000_000;

const untimed: Settings = {
  gridSize: 5,
  timerSeconds: null,
  showCategory: false,
  sound: false,
  teamNames: { A: 'Team A', B: 'Team B' },
};
const timed: Settings = { ...untimed, timerSeconds: 60 };
const DEADLINE = NOW + 60_000;

const correct: GameAction = { type: 'GUESS_CORRECT' };
const wrong: GameAction = { type: 'GUESS_WRONG' };
const reveal: GameAction = { type: 'REVEAL_ANSWER' };
const undo: GameAction = { type: 'UNDO' };
const expire: GameAction = { type: 'TIMER_EXPIRED', now: DEADLINE };
const continueUntimed: GameAction = { type: 'CONTINUE_UNTIMED' };
const next: GameAction = { type: 'NEXT_ROUND', now: NOW };
const ORDER = [2, 0, 1];
const pick = (index: number): GameAction => ({ type: 'PICK_TILE', index });
const startWith = (settings: Settings, order: number[] = ORDER): GameAction => ({
  type: 'START_GAME',
  packId: 'pack',
  settings,
  order,
  now: NOW,
});

function run(state: GameState | null, ...actions: GameAction[]): GameState {
  const result = actions.reduce(gameReducer, state);
  if (result === null) throw new Error('No game running');
  return result;
}
const start = (settings: Settings = untimed) => run(null, startWith(settings));

/** Picks `count` tiles with a wrong guess between them, ending in guessing. */
function pickTiles(state: GameState, count: number): GameState {
  let current = state;
  for (let i = 0; i < count; i += 1) {
    if (i > 0) current = run(current, wrong);
    current = run(current, pick(i));
  }
  return current;
}

describe('starting a game', () => {
  it.each([3, 5] as const)('covers every tile on a %i-wide grid', (gridSize) => {
    const state = start({ ...untimed, gridSize });
    expect(state.revealed).toEqual(Array(gridSize ** 2).fill(false));
    expect(state).toMatchObject({ phase: 'picking', turn: 'A', scores: { A: 0, B: 0 } });
  });

  it('snapshots the settings', () => {
    const settings: Settings = { ...untimed, teamNames: { A: 'Red', B: 'Blue' } };
    const state = start(settings);
    settings.teamNames.A = 'Changed';
    settings.gridSize = 3;
    expect(state.settings.teamNames.A).toBe('Red');
    expect(state.settings.gridSize).toBe(5);
  });

  it('keeps its own copy of the playing order', () => {
    const order = [1, 2, 0];
    const state = run(null, startWith(untimed, order));
    order.reverse();
    expect(state.order).toEqual([1, 2, 0]);
    expect(state.roundIndex).toBe(0);
  });

  it('ends after as many images as the order holds', () => {
    let state = run(null, startWith(untimed, [1, 0]));
    state = run(state, reveal, next);
    expect(state).toMatchObject({ phase: 'picking', roundIndex: 1 });
    state = run(state, reveal, next);
    expect(state).toMatchObject({ phase: 'gameOver', roundIndex: 1 });
  });

  it('sets a deadline only when the timer is on', () => {
    expect(start(timed).deadline).toBe(DEADLINE);
    expect(start(untimed).deadline).toBeNull();
  });
});

describe('scoring', () => {
  it.each([
    [5, 1, 24],
    [5, 10, 15],
    [5, 24, 1],
    [5, 25, 1], // the minimum: no tiles are left
    [3, 1, 8],
    [3, 9, 1],
  ] as const)('on a %i-wide grid, tile %i scores %i', (gridSize, tiles, points) => {
    const guessing = pickTiles(start({ ...untimed, gridSize }), tiles);
    const state = run(guessing, correct);
    const winner = tiles % 2 === 1 ? 'A' : 'B';
    expect(state.phase).toBe('roundOver');
    expect(state.scores).toEqual({ A: 0, B: 0, [winner]: points });
    expect(state.roundResult).toEqual({ winner, points });
  });

  it('adds up across rounds', () => {
    // A wins round 1. B starts round 2, misses, and A wins again.
    const state = run(start(), pick(0), correct, next, pick(0), wrong, pick(1), correct);
    expect(state.scores).toEqual({ A: 24 + 23, B: 0 });
  });

  it('gives nobody points when the host reveals the answer', () => {
    for (const state of [
      run(start(), reveal),
      run(start(), pick(0), reveal),
      run(start(timed), expire, reveal),
    ]) {
      expect(state.phase).toBe('roundOver');
      expect(state.scores).toEqual({ A: 0, B: 0 });
      expect(state.roundResult).toEqual({ winner: null, points: 0 });
    }
  });
});

it('names the leading team, or nobody on a tie', () => {
  expect(leadingTeam({ A: 5, B: 3 })).toBe('A');
  expect(leadingTeam({ A: 3, B: 5 })).toBe('B');
  expect(leadingTeam({ A: 4, B: 4 })).toBeNull();
});

describe('more than two teams', () => {
  const three: Settings = { ...untimed, teamNames: { A: 'Red', B: 'Blue', C: 'Green' } };

  it('gives every team a score and starts with the first', () => {
    expect(start(three)).toMatchObject({ turn: 'A', startingTeam: 'A' });
    expect(start(three).scores).toEqual({ A: 0, B: 0, C: 0 });
  });

  it('passes the turn round the teams in order and back to the first', () => {
    let state = run(start(three), pick(0), wrong);
    expect(state.turn).toBe('B');
    state = run(state, pick(1), wrong);
    expect(state.turn).toBe('C');
    state = run(state, pick(2), wrong);
    expect(state.turn).toBe('A');
  });

  it('scores for the team on turn only', () => {
    const state = run(start(three), pick(0), wrong, pick(1), wrong, pick(2), correct);
    expect(state.scores).toEqual({ A: 0, B: 0, C: 22 });
    expect(state.roundResult).toEqual({ winner: 'C', points: 22 });
  });

  it('rotates the starting team from image to image', () => {
    const starters = [start(three)];
    for (let i = 0; i < 2; i += 1) starters.push(run(starters.at(-1)!, reveal, next));
    expect(starters.map((state) => state.startingTeam)).toEqual(['A', 'B', 'C']);
    // With four images the fourth would start with the first team again.
    const four = run(run(null, startWith(three, [0, 1, 2, 3])), reveal, next, reveal, next, reveal, next);
    expect(four).toMatchObject({ startingTeam: 'A', turn: 'A' });
  });

  it('works with the most teams a game can have', () => {
    const six: Settings = { ...untimed, teamNames: { A: '', B: '', C: '', D: '', E: '', F: '' } };
    let state = start(six);
    for (let i = 0; i < 5; i += 1) state = run(state, pick(i), wrong);
    expect(state.turn).toBe('F');
    expect(run(state, pick(5), wrong).turn).toBe('A');
  });

  it('does not start a game with fewer than two teams', () => {
    expect(gameReducer(null, startWith({ ...untimed, teamNames: { A: 'Solo' } }))).toBeNull();
  });

  it('names a leader only when one team is clear at the top', () => {
    expect(leadingTeam({ A: 5, B: 3, C: 9 })).toBe('C');
    expect(leadingTeam({ A: 9, B: 3, C: 9 })).toBeNull();
    expect(leadingTeam({ A: 0, B: 0, C: 0 })).toBeNull();
  });
});

describe('turns', () => {
  it('reveals the picked tile and keeps the turn for the guess', () => {
    const state = run(start(), pick(7));
    expect(state.revealed.flatMap((shown, i) => (shown ? [i] : []))).toEqual([7]);
    expect(state).toMatchObject({ phase: 'guessing', turn: 'A' });
  });

  it('passes the turn after a wrong guess', () => {
    expect(run(start(), pick(0), wrong)).toMatchObject({ phase: 'picking', turn: 'B' });
  });

  it('keeps alternating guesses once no tiles are left', () => {
    const all = pickTiles(start({ ...untimed, gridSize: 3 }), 9);
    expect(all.turn).toBe('A');
    const once = run(all, wrong);
    expect(once).toMatchObject({ phase: 'guessing', turn: 'B' });
    expect(run(once, wrong)).toMatchObject({ phase: 'guessing', turn: 'A' });
    expect(run(once, correct).scores).toEqual({ A: 0, B: 1 });
  });

  it('ignores a revealed or non-existent tile', () => {
    const state = run(start(), pick(0), wrong);
    for (const index of [0, -1, 25]) expect(gameReducer(state, pick(index))).toBe(state);
  });
});

describe('rounds', () => {
  it('alternates the starting team and covers the board again', () => {
    const second = run(start(), pick(0), correct, next);
    expect(second).toMatchObject({
      roundIndex: 1,
      startingTeam: 'B',
      turn: 'B',
      phase: 'picking',
      roundResult: null,
    });
    expect(second.revealed).not.toContain(true);
    // The starter alternates whoever was on turn when the round ended.
    expect(run(second, pick(0), wrong, reveal, next)).toMatchObject({
      roundIndex: 2,
      startingTeam: 'A',
      turn: 'A',
    });
  });

  it('ends the game after the last image, and a new game can start', () => {
    const over = run(start(), pick(0), correct, next, reveal, next, reveal, next);
    expect(over).toMatchObject({ phase: 'gameOver', scores: { A: 24, B: 0 } });
    expect(run(over, startWith(untimed))).toEqual(start());
  });

  it('restarts the timer for each image', () => {
    const second = run(start(timed), reveal, { ...next, now: NOW + 5_000 } as GameAction);
    expect(second.deadline).toBe(NOW + 65_000);
  });
});

describe('timer', () => {
  it('locks the board at once when it expires in picking', () => {
    const state = run(start(timed), expire);
    expect(state.phase).toBe('timeUp');
    expect(gameReducer(state, pick(0))).toBe(state);
  });

  it('lets the turn finish when it expires in guessing', () => {
    const expired = run(start(timed), pick(0), expire);
    expect(expired).toMatchObject({ phase: 'guessing', turn: 'A', timeExpired: true });
    expect(run(expired, wrong)).toMatchObject({ phase: 'timeUp', turn: 'B' });
    expect(run(expired, correct)).toMatchObject({ phase: 'roundOver', scores: { A: 24, B: 0 } });
  });

  it('continues untimed, and later wrong guesses no longer lock the board', () => {
    const state = run(start(timed), pick(0), expire, wrong, continueUntimed);
    expect(state).toMatchObject({ phase: 'picking', turn: 'B', deadline: null });
    expect(run(state, pick(1), wrong).phase).toBe('picking');
  });

  it('continues into guessing when no tiles are left', () => {
    const all = pickTiles(start({ ...timed, gridSize: 3 }), 9);
    expect(run(all, expire, wrong, continueUntimed).phase).toBe('guessing');
  });

  it('ignores expiry when early, repeated, paused or untimed', () => {
    const running = start(timed);
    expect(gameReducer(running, { type: 'TIMER_EXPIRED', now: DEADLINE - 1 })).toBe(running);
    const expired = run(running, pick(0), expire);
    expect(gameReducer(expired, expire)).toBe(expired);
    const paused = run(running, { type: 'PAUSE', now: NOW });
    expect(gameReducer(paused, expire)).toBe(paused);
    const off = start(untimed);
    expect(gameReducer(off, expire)).toBe(off);
  });

  it('pauses and resumes with the remaining time', () => {
    const paused = run(start(timed), { type: 'PAUSE', now: NOW + 20_000 });
    expect(paused).toMatchObject({ deadline: null, pausedMs: 40_000 });
    const resumed = run(paused, { type: 'RESUME', now: NOW + 500_000 });
    expect(resumed).toMatchObject({ deadline: NOW + 540_000, pausedMs: null });
  });
});

describe('undo', () => {
  it('steps back through every action to the start', () => {
    const steps = [start()];
    for (const action of [pick(3), wrong, pick(4), correct, next, reveal]) {
      steps.push(run(steps.at(-1)!, action));
    }
    let state = steps.pop()!;
    while (steps.length > 0) {
      state = run(state, undo);
      expect(state).toEqual(steps.pop());
    }
    expect(gameReducer(state, undo)).toBe(state);
  });

  it('works from gameOver', () => {
    const last = run(start(), reveal, next, reveal, next, reveal);
    expect(run(last, next, undo)).toEqual(last);
  });

  it('does not treat timer actions as undo steps', () => {
    const picked = run(start(timed), pick(0));
    for (const state of [
      run(picked, { type: 'PAUSE', now: NOW }),
      run(picked, { type: 'PAUSE', now: NOW }, { type: 'RESUME', now: NOW + 1 }),
      run(picked, expire),
      run(picked, expire, wrong, continueUntimed),
    ]) {
      expect(state.history.length).toBe(state.phase === 'guessing' ? 1 : 2);
    }
  });

  it('stays paused when a move is undone', () => {
    const state = run(start(timed), pick(0), { type: 'PAUSE', now: NOW + 20_000 }, undo);
    expect(state).toMatchObject({ phase: 'picking', deadline: null, pausedMs: 40_000 });
    expect(state.revealed).not.toContain(true);
  });

  it('never gives time back', () => {
    const state = run(
      start(timed),
      pick(0),
      { type: 'PAUSE', now: NOW + 10_000 },
      { type: 'RESUME', now: NOW + 30_000 },
      wrong,
      undo,
      undo,
    );
    expect(state).toMatchObject({ phase: 'picking', turn: 'A', deadline: DEADLINE + 20_000 });
  });

  it('keeps the board locked when undoing after time ran out', () => {
    const timeUp = run(start(timed), pick(0), wrong, expire);
    expect(timeUp).toMatchObject({ phase: 'timeUp', turn: 'B' });
    // Back to team A's guess: the turn in progress may finish.
    const guess = run(timeUp, undo);
    expect(guess).toMatchObject({ phase: 'guessing', turn: 'A', timeExpired: true });
    expect(run(guess, wrong).phase).toBe('timeUp');
    // Back before the pick: no turn is in progress, so the board is locked.
    const locked = run(guess, undo);
    expect(locked).toMatchObject({ phase: 'timeUp', turn: 'A', timeExpired: true });
    expect(locked.revealed).not.toContain(true);
    expect(run(locked, continueUntimed)).toMatchObject({ phase: 'picking', turn: 'A' });
  });

  it('stays untimed after continuing untimed', () => {
    const state = run(start(timed), pick(0), expire, wrong, continueUntimed, undo);
    expect(state).toMatchObject({ phase: 'guessing', turn: 'A', deadline: null, timeExpired: false });
  });

  it('brings the clock back when a finished round is undone', () => {
    const paused = run(start(timed), pick(0), { type: 'PAUSE', now: NOW + 20_000 });
    expect(run(paused, correct, undo)).toEqual(paused);
    expect(run(start(timed), pick(0), correct, undo).deadline).toBe(DEADLINE);
    const timeUp = run(start(timed), expire);
    expect(run(timeUp, reveal, undo)).toEqual(timeUp);
  });

  it('does not nest histories', () => {
    const state = pickTiles(start(), 10);
    expect(state.history.every((entry) => entry.history.length === 0)).toBe(true);
  });
});

describe('actions in the wrong phase', () => {
  const states: Record<Phase, GameState> = {
    picking: start(timed),
    guessing: run(start(timed), pick(0)),
    timeUp: run(start(timed), expire),
    roundOver: run(start(timed), reveal),
    gameOver: run(start(timed), reveal, next, reveal, next, reveal, next),
  };
  const pause: GameAction = { type: 'PAUSE', now: NOW };
  const resume: GameAction = { type: 'RESUME', now: NOW };
  const ignored: Record<Phase, GameAction[]> = {
    picking: [startWith(timed), correct, wrong, continueUntimed, next, resume],
    guessing: [startWith(timed), pick(1), continueUntimed, next, resume],
    timeUp: [startWith(timed), pick(1), correct, wrong, expire, next, pause, resume],
    roundOver: [
      startWith(timed), pick(1), correct, wrong, expire, continueUntimed, reveal, pause, resume,
    ],
    gameOver: [pick(1), correct, wrong, expire, continueUntimed, reveal, next, pause, resume],
  };
  const cases = (Object.keys(states) as Phase[]).flatMap((phase) =>
    ignored[phase].map((action) => ({ phase, type: action.type, action })),
  );

  it.each(cases)('$phase ignores $type', ({ phase, action }) => {
    expect(states[phase].phase).toBe(phase);
    expect(gameReducer(states[phase], action)).toBe(states[phase]);
  });

  it('ignores everything but START_GAME before a game exists', () => {
    for (const action of [pick(0), correct, wrong, reveal, next, undo]) {
      expect(gameReducer(null, action)).toBeNull();
    }
  });
});
