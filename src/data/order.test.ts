import { describe, expect, it } from 'vitest';
import { shuffledOrder } from './order';

describe('shuffledOrder', () => {
  it('contains every index exactly once', () => {
    for (let run = 0; run < 50; run += 1) {
      expect([...shuffledOrder(7)].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    }
  });

  it('follows the random source it is given', () => {
    expect(shuffledOrder(4, () => 0)).toEqual([1, 2, 3, 0]);
    expect(shuffledOrder(4, () => 0.999)).toEqual([0, 1, 2, 3]);
  });

  it('handles no images and one image', () => {
    expect(shuffledOrder(0)).toEqual([]);
    expect(shuffledOrder(1)).toEqual([0]);
  });
});
