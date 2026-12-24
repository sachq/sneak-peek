import { TEAM_IDS } from './types';
import type { GameAction, GameState, RoundResult, Settings, Team } from './types';

/** The teams in a game, in turn order. */
export const teamsOf = (settings: Settings): Team[] =>
  TEAM_IDS.filter((team) => settings.teamNames[team] !== undefined);

/** Whose turn comes after `team`: the next team in order, wrapping round to the first. */
function nextTeam(settings: Settings, team: Team): Team {
  const teams = teamsOf(settings);
  return teams[(teams.indexOf(team) + 1) % teams.length] ?? team;
}

const countCovered = (revealed: boolean[]): number =>
  revealed.filter((isRevealed) => !isRevealed).length;

/** The team in front, or null for a tie. */
export function leadingTeam(scores: GameState['scores']): Team | null {
  const best = Math.max(...TEAM_IDS.map((team) => scores[team] ?? -1));
  const leaders = TEAM_IDS.filter((team) => scores[team] === best);
  return leaders.length === 1 ? (leaders[0] ?? null) : null;
}

/** The fields that start afresh with every image. */
function freshRound(settings: Settings, startingTeam: Team, now: number) {
  return {
    revealed: Array<boolean>(settings.gridSize ** 2).fill(false),
    turn: startingTeam,
    startingTeam,
    phase: 'picking' as const,
    deadline: settings.timerSeconds === null ? null : now + settings.timerSeconds * 1000,
    pausedMs: null,
    timeExpired: false,
    roundResult: null,
  };
}

/** Applies a timer change. These are not undo steps, so the history is left alone. */
const withTimer = (state: GameState, changes: Partial<GameState>): GameState => ({
  ...state,
  ...changes,
});

/** Applies a move and records the prior state for undo. */
function advance(state: GameState, changes: Partial<GameState>): GameState {
  // Entries drop their own history: nesting it would grow exponentially once saved as JSON.
  return { ...state, ...changes, history: [...state.history, { ...state, history: [] }] };
}

function endRound(
  state: GameState,
  roundResult: RoundResult,
  scores: GameState['scores'],
): GameState {
  return advance(state, {
    phase: 'roundOver',
    scores,
    roundResult,
    deadline: null,
    pausedMs: null,
  });
}

/** `null` means no game has been started. */
export function gameReducer(state: GameState | null, action: GameAction): GameState | null {
  if (action.type === 'START_GAME') {
    if (state !== null && state.phase !== 'gameOver') return state;
    const settings: Settings = {
      ...action.settings,
      teamNames: { ...action.settings.teamNames },
    };
    const teams = teamsOf(settings);
    const [first] = teams;
    // A game needs at least two teams to pass the turn between.
    if (first === undefined || teams.length < 2) return state;
    return {
      packId: action.packId,
      settings,
      order: [...action.order],
      roundIndex: 0,
      scores: Object.fromEntries(teams.map((team) => [team, 0])),
      ...freshRound(settings, first, action.now),
      history: [],
    };
  }

  if (state === null) return state;
  const { phase } = state;

  switch (action.type) {
    case 'PICK_TILE': {
      // Strictly false: an out-of-range index is undefined and must be ignored.
      if (phase !== 'picking' || state.revealed[action.index] !== false) return state;
      return advance(state, {
        revealed: state.revealed.map((value, i) => value || i === action.index),
        phase: 'guessing',
      });
    }

    case 'GUESS_CORRECT': {
      if (phase !== 'guessing') return state;
      const points = Math.max(countCovered(state.revealed), 1);
      return endRound(
        state,
        { winner: state.turn, points },
        { ...state.scores, [state.turn]: (state.scores[state.turn] ?? 0) + points },
      );
    }

    case 'GUESS_WRONG': {
      if (phase !== 'guessing') return state;
      const turn = nextTeam(state.settings, state.turn);
      if (state.timeExpired) return advance(state, { turn, phase: 'timeUp' });
      return advance(state, {
        turn,
        phase: countCovered(state.revealed) > 0 ? 'picking' : 'guessing',
      });
    }

    case 'TIMER_EXPIRED': {
      if (phase !== 'picking' && phase !== 'guessing') return state;
      // Ignore a stale event: the timer is off, paused, already expired or not yet due.
      if (state.deadline === null || state.timeExpired || action.now < state.deadline) return state;
      return withTimer(state, {
        timeExpired: true,
        phase: phase === 'picking' ? 'timeUp' : 'guessing',
      });
    }

    case 'CONTINUE_UNTIMED': {
      if (phase !== 'timeUp') return state;
      return withTimer(state, {
        deadline: null,
        timeExpired: false,
        phase: countCovered(state.revealed) > 0 ? 'picking' : 'guessing',
      });
    }

    case 'REVEAL_ANSWER': {
      if (phase !== 'picking' && phase !== 'guessing' && phase !== 'timeUp') return state;
      return endRound(state, { winner: null, points: 0 }, state.scores);
    }

    case 'NEXT_ROUND': {
      if (phase !== 'roundOver') return state;
      const roundIndex = state.roundIndex + 1;
      if (roundIndex >= state.order.length) return advance(state, { phase: 'gameOver' });
      return advance(state, {
        roundIndex,
        ...freshRound(state.settings, nextTeam(state.settings, state.startingTeam), action.now),
      });
    }

    case 'PAUSE': {
      if (phase !== 'picking' && phase !== 'guessing') return state;
      if (state.deadline === null || state.timeExpired) return state;
      return withTimer(state, {
        deadline: null,
        pausedMs: Math.max(state.deadline - action.now, 0),
      });
    }

    case 'RESUME': {
      if (phase !== 'picking' && phase !== 'guessing') return state;
      if (state.pausedMs === null) return state;
      return withTimer(state, { deadline: action.now + state.pausedMs, pausedMs: null });
    }

    case 'UNDO': {
      const previous = state.history.at(-1);
      if (previous === undefined) return state;
      const restored = { ...previous, history: state.history.slice(0, -1) };
      // Undo rewinds the board, turn and scores, never the clock. While a round is in
      // play the timer stays exactly as it is now.
      const roundInPlay = phase === 'picking' || phase === 'guessing' || phase === 'timeUp';
      if (!roundInPlay || previous.roundIndex !== state.roundIndex) return restored;
      const { deadline, pausedMs, timeExpired } = state;
      return {
        ...restored,
        deadline,
        pausedMs,
        timeExpired,
        // With time already up, the board stays locked unless a turn is waiting to finish.
        phase: timeExpired && restored.phase === 'picking' ? 'timeUp' : restored.phase,
      };
    }
  }
}
