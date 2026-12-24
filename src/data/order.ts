/**
 * A random playing order for `count` images: every index from 0 to count - 1, once each.
 * The game reducer never touches randomness, so the order is made here and handed to it.
 */
export function shuffledOrder(count: number, random: () => number = Math.random): number[] {
  const order = Array.from({ length: count }, (_, index) => index);
  // Fisher-Yates: each position swaps with a random one at or before it.
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const a = order[i];
    const b = order[j];
    if (a === undefined || b === undefined) continue;
    order[i] = b;
    order[j] = a;
  }
  return order;
}
