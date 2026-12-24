import type { GameState } from '../../game/types';
import { isRecord } from '../settings';

/**
 * Where a game being played has got to: all the Answers page needs to follow it from
 * another device. It carries no answers, tiles or scores.
 */
export interface LiveGame {
  packId: string;
  /** When the pack being played was last saved, so another device can tell its copy differs */
  packUpdatedAt: number;
  /** Playing order: each entry points at an image in the pack */
  order: number[];
  /** Position in `order` of the image now in play */
  roundIndex: number;
  finished: boolean;
}

/** The live game as its row in the `live_games` table */
export interface LiveRow {
  pack_id: string | null;
  pack_updated_at: number | null;
  play_order: number[] | null;
  round_index: number | null;
  finished: boolean;
  updated_at: number;
}

/** A position nobody has updated for this long belongs to a game that was abandoned */
export const LIVE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function liveOf(game: GameState, packUpdatedAt: number | undefined): LiveGame {
  return {
    packId: game.packId,
    packUpdatedAt: packUpdatedAt ?? 0,
    order: game.order,
    roundIndex: game.roundIndex,
    finished: game.phase === 'gameOver',
  };
}

/** Two live games with the same key look the same on the Answers page. */
export function liveKey(live: LiveGame | null): string {
  if (!live) return '';
  return [
    live.packId,
    live.packUpdatedAt,
    live.order.join(','),
    live.roundIndex,
    live.finished ? 1 : 0,
  ].join(':');
}

/** The row to save: the game's position, or an empty row when no game is on. */
export function liveRow(live: LiveGame | null, now: number): LiveRow {
  return {
    pack_id: live?.packId ?? null,
    pack_updated_at: live?.packUpdatedAt ?? null,
    play_order: live?.order ?? null,
    round_index: live?.roundIndex ?? null,
    finished: live?.finished ?? false,
    updated_at: now,
  };
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0;

/**
 * Reads a row from the server. Returns null when no game is on, when the row is too old
 * to be a game still being played, or when anything about it is wrong.
 */
export function parseLive(row: unknown, now: number): LiveGame | null {
  if (!isRecord(row)) return null;
  const { pack_id, pack_updated_at, play_order, round_index, finished, updated_at } = row;
  if (
    typeof pack_id !== 'string' ||
    !isCount(pack_updated_at) ||
    !Array.isArray(play_order) ||
    play_order.length === 0 ||
    !play_order.every(isCount) ||
    new Set(play_order).size !== play_order.length ||
    !isCount(round_index) ||
    round_index >= play_order.length ||
    typeof finished !== 'boolean' ||
    !isCount(updated_at) ||
    now - updated_at > LIVE_MAX_AGE_MS
  ) {
    return null;
  }
  return {
    packId: pack_id,
    packUpdatedAt: pack_updated_at,
    order: play_order,
    roundIndex: round_index,
    finished,
  };
}
