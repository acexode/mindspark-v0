import { findPhrase, prepare } from "./text";
import type { IncorrectStatement, Marking, PointResult, TeachBackSpec } from "./types";

/**
 * The offline quick check: for each key point, does any accepted phrase appear (not negated) in the answer?
 * Generous by design, and labelled as a quick check. It never says "partly": a phrase is there or it is not.
 * The sentence the phrase was found in is kept as the evidence, so feedback can show the student their own words.
 */
const MAX_EVIDENCE = 160;

export function sentences(answer: string): string[] {
  return answer
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function clip(text: string): string {
  return text.length > MAX_EVIDENCE ? `${text.slice(0, MAX_EVIDENCE - 1).trimEnd()}…` : text;
}

/** The first sentence in which any of the phrases appears affirmed, or null. */
export function firstSentenceWith(parts: readonly { raw: string; tokens: string[] }[], phrases: readonly string[]): string | null {
  const prepared = phrases.map(prepare);
  for (const part of parts) {
    if (prepared.some((p) => findPhrase(part.tokens, p) >= 0)) return part.raw;
  }
  return null;
}

/**
 * Words and pairs that show a sentence rejects a claim rather than making it: "a common mistake is to say …",
 * "some people think … but that is wrong". Such a sentence never counts as the student's own error. Stemmed,
 * like the answer tokens. This can only remove a flag, never add one.
 */
const DISOWNING_WORDS = new Set(["wrong", "mistak", "incorrect", "untru", "fals", "myth", "misconception", "error"]);
const DISOWNING_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["people", "think"], ["student", "think"], ["some", "think"], ["some", "say"], ["people", "say"], ["student", "say"],
];

export function disowns(tokens: readonly string[]): boolean {
  if (tokens.some((t) => DISOWNING_WORDS.has(t))) return true;
  return tokens.some((t, i) => DISOWNING_PAIRS.some(([x, y]) => t === x && tokens[i + 1] === y));
}

export function quickCheck(spec: Pick<TeachBackSpec, "points" | "errors">, answer: string): Marking {
  const parts = sentences(answer).map((raw) => ({ raw, tokens: prepare(raw) }));
  const points: PointResult[] = spec.points.map((point) => {
    const found = point.accept.length > 0 ? firstSentenceWith(parts, point.accept) : null;
    return found ? { id: point.id, status: "covered", evidence: clip(found) } : { id: point.id, status: "missing" };
  });
  const incorrect: IncorrectStatement[] = [];
  const owned = parts.filter((part) => !disowns(part.tokens));
  for (const error of spec.errors) {
    const found = firstSentenceWith(owned, error.detect);
    if (found) incorrect.push({ text: clip(found), correction: error.correction, keyPoint: error.keyPoint });
  }
  return { mode: "quick", points, incorrect };
}
