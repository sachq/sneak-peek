import { teamsOf } from '../game/reducer';
import { TEAM_IDS } from '../game/types';
import type { GameState, Phase, RoundResult, Team } from '../game/types';
import { isRecord, parseSettings } from './settings';

const STORAGE_KEY = 'sneak-peek:game';
const PHASES: Phase[] = ['picking', 'guessing', 'timeUp', 'roundOver', 'gameOver'];

const isTeam = (value: unknown): value is Team => TEAM_IDS.includes(value as Team);
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;
const isTimeOrNull = (value: unknown): value is number | null =>
  value === null || (typeof value === 'number' && Number.isFinite(value));

/** A playing order: at least one image, and none of them twice. */
const isOrder = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.every(isCount) &&
  new Set(value).size === value.length;

function parseRoundResult(value: unknown): RoundResult | null | undefined {
  if (value === null) return null;
  if (!isRecord(value) || !isCount(value.points)) return undefined;
  if (value.winner !== null && !isTeam(value.winner)) return undefined;
  return { winner: value.winner, points: value.points };
}

/** One state without its undo history, or null if anything about it is wrong. */
function parseSnapshot(value: unknown): Omit<GameState, 'history'> | null {
  if (!isRecord(value) || !isRecord(value.settings) || !isRecord(value.scores)) return null;
  const settings = parseSettings(value.settings);
  const { packId, order, roundIndex, revealed, turn, startingTeam, phase, deadline, pausedMs, timeExpired } =
    value;
  const teams = teamsOf(settings);
  const playing = (value: unknown): value is Team => isTeam(value) && teams.includes(value);
  // Exactly one score for each team in the game.
  const scores: GameState['scores'] = {};
  for (const team of teams) {
    const score = value.scores[team];
    if (!isCount(score)) return null;
    scores[team] = score;
  }
  const roundResult = parseRoundResult(value.roundResult);
  if (
    typeof packId !== 'string' ||
    !isOrder(order) ||
    !isCount(roundIndex) ||
    roundIndex >= order.length ||
    !Array.isArray(revealed) ||
    revealed.length !== settings.gridSize ** 2 ||
    !revealed.every((tile) => typeof tile === 'boolean') ||
    !playing(turn) ||
    !playing(startingTeam) ||
    (roundResult?.winner != null && !teams.includes(roundResult.winner)) ||
    !PHASES.includes(phase as Phase) ||
    !isTimeOrNull(deadline) ||
    !isTimeOrNull(pausedMs) ||
    typeof timeExpired !== 'boolean' ||
    roundResult === undefined
  ) {
    return null;
  }
  return {
    packId,
    settings,
    order,
    roundIndex,
    revealed: revealed as boolean[],
    turn,
    startingTeam,
    scores,
    phase: phase as Phase,
    deadline,
    pausedMs,
    timeExpired,
    roundResult,
  };
}

/** Rebuilds a game read from storage. Returns null unless every part of it is valid. */
export function parseGameState(value: unknown): GameState | null {
  const current = parseSnapshot(value);
  if (!current || !isRecord(value) || !Array.isArray(value.history)) return null;
  const history: GameState[] = [];
  for (const entry of value.history) {
    const snapshot = parseSnapshot(entry);
    if (!snapshot) return null;
    history.push({ ...snapshot, history: [] });
  }
  return { ...current, history };
}

export function loadGame(): GameState | null {
  try {
    return parseGameState(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return null;
  }
}

export function saveGame(state: GameState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage is full or blocked: the game carries on, but a refresh would lose it.
  }
}

export function clearGame(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear if storage is blocked.
  }
}
