import { describe, expect, it } from 'vitest';
import { roundCodes } from './codes';

const rounds = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `round-${i}` }));

describe('roundCodes', () => {
  it('gives each image a three-character code', () => {
    for (const code of roundCodes(rounds(20))) expect(code).toMatch(/^[A-HJ-NP-Z2-9]{3}$/);
  });

  it('never repeats a code within a pack', () => {
    const codes = roundCodes(rounds(2000));
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('keeps an image’s code the same from one game to the next', () => {
    expect(roundCodes(rounds(5))).toEqual(roundCodes(rounds(5)));
  });

  it('does not depend on the answer', () => {
    const [a] = roundCodes([{ id: 'x', answer: 'Eiffel Tower' } as { id: string }]);
    const [b] = roundCodes([{ id: 'x', answer: 'Taj Mahal' } as { id: string }]);
    expect(a).toBe(b);
  });
});
