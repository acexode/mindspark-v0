/** How the pieces of a formula are put together in words. All pure: words in, words out. */

/** Short things need no "all over" or pause: a number, a letter, a word, or two symbols side by side (P 1, E A). */
function isSimple(words: string[]): boolean {
  return words.length <= 1;
}

const isSymbol = (word: string) => /^[A-Za-z]$|^\d[\d.,]*$|^(alpha|beta|gamma|delta|theta|lambda|mu|rho|sigma|tau|phi|omega|pi)$/.test(word);
const isPair = (words: string[]) => words.length === 2 && words.every(isSymbol);

export function grouped(words: string[]): string[] {
  return isSimple(words) ? words : [...words, ","];
}

export function fraction(top: string[], bottom: string[]): string[] {
  // dy/dx is said "d y by d x".
  if (/^(d|partial)$/.test(bottom[0] ?? "") && top[0] === bottom[0] && bottom.length > 1) return [...top, "by", ...bottom, ","];
  const shortTop = isSimple(top) || isPair(top);
  if (shortTop && (isSimple(bottom) || isPair(bottom))) return [...top, "over", ...bottom, ...(isSimple(top) && isSimple(bottom) ? [] : [","])];
  if (isSimple(top)) return [...top, "over", ...bottom, ","];
  return [...top, ", all over", ...bottom, ","];
}

/** Things nothing can be raised to a power: a sign, a comma, an opening bracket. */
const NOT_A_BASE = /^(,.*|plus|minus|times|over|equals|gives|to|by|and|or|not|of|open bracket|the set|divided by|plus or minus|implies|is .*|tends to|changes to|choose)$/;

export const isBase = (word: string | undefined) => word !== undefined && word !== "" && !NOT_A_BASE.test(word);

export function power(exponent: string[], base = "", inSets = false): string[] {
  const text = exponent.join(" ");
  if (text === "2") return ["squared"];
  if (text === "3") return ["cubed"];
  if (text === "composed with" || text === "degree" || text === "degrees") return ["degrees"];
  if (/^prime( prime)*$/.test(text) || text === "star") return exponent;
  if (text === "T") return ["transpose"];
  if (text === "c" && inSets) return ["complement"];
  if (text === "minus 1" && /^[fghABCP]$/.test(base)) return ["inverse"];
  // An ion's charge: Na^+ → "Na plus", SO_4^{2-} → "2 minus".
  if (/^(\d+ )?(plus|minus)$/.test(text)) return exponent;
  // Alleles and sex-linked genes: I^A, X^H.
  if (/^[IX]$/.test(base) && /^[A-Zah]$/.test(text)) return exponent;
  return ["to the power", ...grouped(exponent)];
}

export function subscript(sub: string[]): string[] {
  return isSimple(sub) ? sub : ["sub", ...sub, ","];
}

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth"];

export function matrix(rows: string[][][], isDeterminant: boolean): string[] {
  const name = isDeterminant ? "the determinant" : "the matrix";
  const cells = (row: string[][]) => row.flatMap((cell) => [...cell, ","]);
  if (rows.length > 1 && rows.every((row) => row.length === 1)) return ["the column", ...rows.flatMap(cells)];
  if (rows.length === 1) return ["the row", ...cells(rows[0]!)];
  return [name, ",", ...rows.flatMap((row, i) => [`${ORDINALS[i] ?? "next"} row`, ...cells(row)])];
}

/** Joins words into a sentence a speech engine reads cleanly. */
export function tidy(words: string[]): string {
  return words
    .filter((w) => w.length > 0)
    .join(" ")
    .replace(/\bprime prime prime\b/g, "triple prime")
    .replace(/\bprime prime\b/g, "double prime")
    .replace(/\s+,/g, ",")
    .replace(/,(\s*,)+/g, ",")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .replace(/\s+/g, " ");
}
