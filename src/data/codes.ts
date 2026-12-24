/** Letters and digits that are hard to mistake for one another when read off a TV. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 3;

function hash(text: string): number {
  // FNV-1a
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

function codeFor(id: string, attempt: number): string {
  let value = hash(`${id}#${attempt}`);
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) {
    code += ALPHABET[value % ALPHABET.length];
    value = Math.floor(value / ALPHABET.length);
  }
  return code;
}

/**
 * A short code for each image, in the order given. It is shown on the play screen so
 * the admin can look the answer up in another tab. A code comes from the image's id
 * alone, so it says nothing about the answer and stays the same from game to game.
 */
export function roundCodes(rounds: readonly { id: string }[]): string[] {
  const taken = new Set<string>();
  return rounds.map(({ id }) => {
    let attempt = 0;
    let code = codeFor(id, attempt);
    // Two images in one pack never share a code.
    while (taken.has(code)) code = codeFor(id, (attempt += 1));
    taken.add(code);
    return code;
  });
}
