import { textProblem, tidy } from "@/lib/domain/classes/words";

/** Four names in full fit; an address or a sentence doesn't. */
export const MAX_NAME = 60;
export const MAX_ADMISSION = 30;

const LETTER = /\p{L}/u;

/** "OBI ADA-MARIE" and "obi ada-marie" become "Obi Ada-Marie". A name somebody took care over is left as it is. */
export function tidyName(raw: string): string {
  const name = tidy(raw).replace(/^[\d.)\-\s*]+(?=\p{L})/u, "").replace(/[\s,.;:*-]+$/u, "").replace(/\s*,\s*/g, " ");
  const letters = name.replace(/[^\p{L}]/gu, "");
  if (!letters || (letters !== letters.toUpperCase() && letters !== letters.toLowerCase())) return name;
  return name.toLowerCase().replace(/(^|[\s'’\-.(])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

export function nameProblem(name: string): string | null {
  if (!LETTER.test(name)) return "There is no name here.";
  if (/\d/.test(name)) return "A name can't have numbers in it.";
  return textProblem(name, "The name", MAX_NAME);
}

/** Letters only, no accents, lower case. */
export const plain = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ß/g, "ss").replace(/ø/g, "o").replace(/ɗ/g, "d").replace(/ɓ/g, "b").replace(/ƙ/g, "k").replace(/ə/g, "e").replace(/[^a-z0-9\s]/g, "");

/** A name's words in one fixed order, so "Obi, Ada" and "ADA OBI" are the same person. */
export const nameWords = (name: string): string[] => plain(name.replace(/[-.]/g, " ")).split(/\s+/).filter((w) => w.length > 1).sort();
export const nameKey = (name: string): string => nameWords(name).join(" ");

/** One has every word of the other and at least two are shared: "Ada Obi" and "Obi Ada Chioma". */
export function looksLike(a: readonly string[], b: readonly string[]): boolean {
  const [few, many] = a.length <= b.length ? [a, b] : [b, a];
  return few.length >= 2 && few.every((w) => many.includes(w));
}

const MAX_BASE = 22;

/** The start of a username, from the first two names: "obi.ada". Every country's letters become plain ones, so it can be typed anywhere. */
export function usernameBase(name: string): string {
  const [first = "", second = ""] = plain(name).split(/\s+/).filter((w) => /[a-z]/.test(w));
  const base = [first.slice(0, 14), second].filter(Boolean).join(".").slice(0, MAX_BASE).replace(/\.$/, "");
  return base.length >= 3 ? base : `${base || "student"}.${base ? "student" : "new"}`.slice(0, MAX_BASE);
}

/** Tried in turn until one is free: the name alone, then with a short number, longer each time. */
export function* usernamesFor(name: string, pick: (n: number) => number): Generator<string> {
  const base = usernameBase(name);
  yield base;
  for (const digits of [2, 2, 2, 3, 3, 3, 4, 4, 4, 6, 6, 6]) {
    const low = 10 ** (digits - 1);
    yield `${base}${low + pick(9 * low)}`;
  }
}
