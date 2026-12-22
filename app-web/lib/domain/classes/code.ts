/**
 * Class codes are read out loud, copied from a board at the back of a room, and typed on a phone. So no character
 * looks like another (no 0/O, 1/I/L, 5/S, 8/B) and none sounds like another (of the letters that rhyme, B C D E G P T V,
 * only C is used; K but not J or A; M but not N; F but not S). No vowels, so a code never spells a word.
 */
const ALPHABET = "CFHKMRWXY234679";
export const CODE_LENGTH = 6;
const CODE = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);

/** `pick(n)` returns a whole number from 0 to n - 1; the server passes a cryptographic one. */
export function newClassCode(pick: (n: number) => number): string {
  let code = "";
  while (code.length < CODE_LENGTH) {
    const next = ALPHABET[pick(ALPHABET.length)]!;
    // "Double C" is where a code read out loud goes wrong.
    if (!code.endsWith(next)) code += next;
  }
  return code;
}

/** What someone typed, tidied ("khm-4r7" is KHM4R7), or null when it cannot be a class code. */
export function readClassCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return CODE.test(code) ? code : null;
}

/** In two groups of three, the way it is easiest to say and copy. */
export function showClassCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
