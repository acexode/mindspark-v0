import { shuffle } from "./shuffle";

/** "All of the above", "Both A and B": these only make sense where they were written. */
const POINTS_AT_OPTIONS = /\b(?:above|below|all of (?:these|them)|none of (?:these|them))\b|\b[A-D]\s*(?:,|and|or|&)\s*[A-D]\b|\boptions?\s*\(?[A-D]\b/i;

export function pointsAtOptions(texts: readonly string[]): boolean {
  return texts.some((text) => POINTS_AT_OPTIONS.test(text));
}

/** Options in a new order, unless one of them points at the others: then they stay as they were written. */
export function mixOptions<T extends { text: string }>(options: readonly T[], random?: () => number): T[] {
  return pointsAtOptions(options.map((o) => o.text)) ? [...options] : shuffle(options, random);
}
