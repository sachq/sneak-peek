import { isRecord } from '../settings';
import type { CropArea } from '../types';

/** An image of a pack as sync passes it around: the picture is a file name in the bucket */
export interface RemoteRound {
  id: string;
  answer: string;
  description: string;
  /** SHA-256 of the picture, which is also its file name */
  image: string;
  source?: { image: string; area: CropArea };
}

export interface RemotePack {
  id: string;
  name: string;
  category: string;
  rounds: RemoteRound[];
  updatedAt: number;
}

const HASH = /^[0-9a-f]{64}$/;
const isHash = (value: unknown): value is string => typeof value === 'string' && HASH.test(value);
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

function parseArea(value: unknown): CropArea | null {
  if (!isRecord(value)) return null;
  const { x, y, width, height } = value;
  return isCount(x) && isCount(y) && isCount(width) && isCount(height)
    ? { x, y, width, height }
    : null;
}

/** Reads a row of the rounds table. */
function parseRound(value: unknown): (RemoteRound & { position: number }) | null {
  if (!isRecord(value) || typeof value.id !== 'string' || !isHash(value.image)) return null;
  const round: RemoteRound & { position: number } = {
    id: value.id,
    answer: typeof value.answer === 'string' ? value.answer : '',
    description: typeof value.description === 'string' ? value.description : '',
    image: value.image,
    position: isCount(value.position) ? value.position : 0,
  };
  if (isHash(value.source_image)) {
    const area = parseArea(value.source_area);
    if (area) round.source = { image: value.source_image, area };
  }
  return round;
}

/**
 * Reads a row of the packs table with its rounds rows. A row that cannot be trusted
 * gives null and is left alone.
 */
export function parseRemotePack(row: unknown): RemotePack | null {
  if (!isRecord(row) || typeof row.id !== 'string' || !isCount(row.updated_at)) return null;
  const list = Array.isArray(row.rounds) ? row.rounds : [];
  const rounds = list.map(parseRound);
  // A pack with an image that cannot be read is skipped whole, never stored half.
  if (rounds.some((round) => round === null)) return null;
  const inOrder = (rounds as (RemoteRound & { position: number })[])
    .sort((a, b) => a.position - b.position)
    .map(({ position: _position, ...round }) => round);
  return {
    id: row.id,
    name: typeof row.name === 'string' ? row.name : '',
    category: typeof row.category === 'string' ? row.category : '',
    rounds: inOrder,
    updatedAt: row.updated_at,
  };
}

/** Every picture file the packs on the server refer to. */
export function usedImages(packs: RemotePack[]): Set<string> {
  const used = new Set<string>();
  for (const pack of packs) {
    for (const round of pack.rounds) {
      used.add(round.image);
      if (round.source) used.add(round.source.image);
    }
  }
  return used;
}
