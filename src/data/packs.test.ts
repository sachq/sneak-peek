import { describe, expect, it } from 'vitest';
import { normalisePack, packProblem } from './packs';
import type { Pack } from './types';

const image = new Blob([]);
const round = (id: string, category?: string) => ({
  id,
  image,
  answer: id,
  description: '',
  ...(category === undefined ? {} : { category }),
});

describe('normalisePack', () => {
  it('leaves an up-to-date pack as it is', () => {
    const pack: Pack = { id: 'p', name: 'Films', category: 'Actors', rounds: [round('a')] };
    expect(normalisePack(pack)).toEqual(pack);
  });

  it('moves the first category found on the images to the pack', () => {
    const old = {
      id: 'p',
      name: 'Films',
      rounds: [round('a', ' '), round('b', 'Actors'), round('c', 'Singers')],
    };
    expect(normalisePack(old)).toEqual({
      id: 'p',
      name: 'Films',
      category: 'Actors',
      rounds: [round('a'), round('b'), round('c')],
    });
  });

  it('keeps the pack’s own category over the images’', () => {
    const old = { id: 'p', name: '', category: 'Places', rounds: [round('a', 'Actors')] };
    expect(normalisePack(old).category).toBe('Places');
  });

  it('has an empty category when none was ever set', () => {
    expect(
      normalisePack({ id: 'p', name: '', category: '  ', rounds: [round('a')] }).category,
    ).toBe('');
    expect(normalisePack({ id: 'p', name: '', rounds: [round('a')] }).category).toBe('');
  });
});

describe('packProblem', () => {
  const ready: Pack = { id: 'p', name: 'Films', category: 'Actors', rounds: [round('a')] };

  it('passes a pack with a category, images and answers', () => {
    expect(packProblem(ready)).toBeNull();
  });

  it.each([
    ['no category', { ...ready, category: ' ' }, 'No category yet'],
    ['no images', { ...ready, rounds: [] }, 'No images yet'],
    [
      'a missing answer',
      { ...ready, rounds: [{ ...round('a'), answer: '' }] },
      'Some images have no answer',
    ],
  ])('holds back a pack with %s', (_, pack, problem) => {
    expect(packProblem(pack)).toBe(problem);
  });
});
