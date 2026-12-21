/**
 * Confidence-based learning: before some answers the student says how sure they are. The rating changes how much
 * the answer counts (a lucky guess counts for less) and, over time, shows whether their certainty can be trusted.
 * Pure: no browser, network or storage.
 */

export type Confidence = 1 | 2 | 3;

export const GUESSING: Confidence = 1;
export const FAIRLY_SURE: Confidence = 2;
export const VERY_SURE: Confidence = 3;

export const CONFIDENCE_LEVELS: ReadonlyArray<{ value: Confidence; label: string }> = [
  { value: 1, label: "Guessing" },
  { value: 2, label: "Fairly sure" },
  { value: 3, label: "Very sure" },
];

/**
 * Where a question is being answered. Timed mocks and the daily timed set are never asked: a rating costs
 * seconds the student needs for the paper.
 */
export type ConfidenceSurface = "lesson" | "practice" | "quiz" | "notebook" | "mock" | "timed-set";

export interface ConfidenceContext {
  questionId: string;
  surface: ConfidenceSurface;
  /** The student's "Ask how sure I am" setting. */
  enabled: boolean;
}

/** About one question in five, outside the notebook. */
export const ASK_ONE_IN = 5;

/** FNV-1a, 32 bit: small, stable across runtimes, and good enough to spread question ids evenly. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Whether to ask before this answer. Deterministic from the question id and the seed (the student's local date),
 * so a reload, or the server and the browser, always agree; tomorrow a different fifth of the bank is asked.
 * Every notebook question is asked: those are the answers where knowing a guess from real recall matters most.
 */
export function shouldAskConfidence(context: ConfidenceContext, seed: string): boolean {
  if (!context.enabled) return false;
  switch (context.surface) {
    case "mock":
    case "timed-set":
      return false;
    case "notebook":
      return true;
    default:
      return hash(`${context.questionId}|${seed}`) % ASK_ONE_IN === 0;
  }
}

/**
 * Reads a confidence value sent by the browser. `undefined` and `null` mean "not asked"; anything else that is
 * not exactly 1, 2 or 3 is invalid and the caller rejects the request rather than guess what was meant.
 */
export function parseConfidence(value: unknown): { ok: true; value: Confidence | undefined } | { ok: false } {
  if (value === undefined || value === null) return { ok: true, value: undefined };
  if (value === 1 || value === 2 || value === 3) return { ok: true, value };
  return { ok: false };
}

/** The one short line shown after answering, only where the rating changed something. Null otherwise. */
export function confidenceFeedback(correct: boolean, confidence: Confidence | undefined): { tone: "guess" | "surprise"; text: string } | null {
  if (correct && confidence === GUESSING) {
    return { tone: "guess", text: "Right, but you were guessing. It will come back in a few days to make sure." };
  }
  if (!correct && confidence === VERY_SURE) {
    return { tone: "surprise", text: "You were very sure, but this one is wrong. That is worth a closer look." };
  }
  return null;
}
