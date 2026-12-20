/**
 * Grounding: an item that claims to come from a lesson carries a `sourceRef`,
 * a short quote that must appear in that lesson. Lesson blocks have no stable
 * ids, so a quote is the reference; it survives blocks being reordered.
 *
 * Matching ignores what differs between how a lesson and a note write the same
 * words: case, markdown marks, `$` and backslashes around maths, typographic
 * dashes and quotes, and runs of whitespace.
 */

export const MIN_SOURCE_REF = 6;
export const MAX_SOURCE_REF = 160;

export function normaliseForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[*`#$\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when the quote appears in any of the source passages. */
export function isGrounded(quote: string, sources: readonly string[]): boolean {
  const needle = normaliseForMatch(quote);
  if (needle.length < MIN_SOURCE_REF) return false;
  return sources.some((source) => normaliseForMatch(source).includes(needle));
}

/** Words in a short note, counting each `$…$` maths span as one word. */
export function wordCount(text: string): number {
  return text
    .replace(/\$[^$]+\$/g, " M ")
    .split(/\s+/)
    .filter(Boolean).length;
}
