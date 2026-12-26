import type { Pack } from './types';

export const UNTITLED_PACK = 'Untitled pack';

/** The address of the editor for a pack that has not been saved yet: "/packs/new" */
export const NEW_PACK = 'new';

export const newPack = (): Pack => ({
  id: crypto.randomUUID(),
  name: '',
  category: '',
  rounds: [],
});

/**
 * Brings a stored or imported pack up to date. Categories used to sit on each image;
 * a pack now has one. Such a pack takes the first category its images had, and the
 * images lose theirs. A pack that never had one gets an empty category to fill in.
 */
export function normalisePack(stored: Omit<Pack, 'category'> & { category?: string }): Pack {
  type OldRound = Pack['rounds'][number] & { category?: unknown };
  const rounds: OldRound[] = stored.rounds;
  const inherited = rounds
    .map((round) => (typeof round.category === 'string' ? round.category.trim() : ''))
    .find((category) => category !== '');
  return {
    ...stored,
    category: stored.category?.trim() || inherited || '',
    rounds: rounds.map(({ category: _old, ...round }) => round),
  };
}

/**
 * A pack taken from someone else, as the taker's own: new ids, so it never replaces
 * or follows the original, and private until its new owner says otherwise.
 */
export function asOwnCopy(pack: Pack): Pack {
  const { isPublic: _public, updatedAt: _saved, ...rest } = pack;
  return {
    ...rest,
    id: crypto.randomUUID(),
    rounds: pack.rounds.map((round) => ({ ...round, id: crypto.randomUUID() })),
  };
}

export const imageCount = (count: number) => `${count} ${count === 1 ? 'image' : 'images'}`;

/** Why a pack cannot be played yet, or null when it is ready. */
export function packProblem(pack: Pack): string | null {
  if (pack.category.trim() === '') return 'No category yet';
  if (pack.rounds.length === 0) return 'No images yet';
  if (pack.rounds.some((round) => round.answer.trim() === '')) return 'Some images have no answer';
  return null;
}
