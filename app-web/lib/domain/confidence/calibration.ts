import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { CONFIDENCE_LEVELS, type Confidence } from "./confidence";

/** Below this many rated answers the numbers swing too much to show. */
export const MIN_RATED_ANSWERS = 30;
/** A level needs this many answers before a sentence is written about it. */
const MIN_PER_LEVEL = 10;

export interface LevelAccuracy {
  level: Confidence;
  label: string;
  count: number;
  correct: number;
  /** Whole percent, or null when the student never chose this level. */
  accuracy: number | null;
}

export interface Calibration {
  rated: number;
  levels: LevelAccuracy[];
}

/**
 * How often the student is right at each confidence level, from rated answers in the evidence log.
 * Null below 30 rated answers. Derived on read; nothing is stored.
 */
export function calibration(events: readonly EvidenceEvent[]): Calibration | null {
  const tally = new Map<Confidence, { count: number; correct: number }>(CONFIDENCE_LEVELS.map((l) => [l.value, { count: 0, correct: 0 }]));
  let rated = 0;
  for (const event of events) {
    if (event.k !== "answer" || event.conf === undefined) continue;
    const t = tally.get(event.conf)!;
    t.count++;
    if (event.ok) t.correct++;
    rated++;
  }
  if (rated < MIN_RATED_ANSWERS) return null;
  return {
    rated,
    levels: CONFIDENCE_LEVELS.map(({ value, label }) => {
      const t = tally.get(value)!;
      return { level: value, label, count: t.count, correct: t.correct, accuracy: t.count > 0 ? Math.round((t.correct / t.count) * 100) : null };
    }),
  };
}

const PHRASE: Record<Confidence, { you: string; they: string }> = {
  3: { you: "When you say you're very sure", they: "is very sure of an answer" },
  2: { you: "When you say you're fairly sure", they: "is fairly sure of an answer" },
  1: { you: "When you're guessing", they: "is guessing" },
};

/**
 * One sentence about the most telling level with enough answers: very sure first, then fairly sure, then guessing.
 * `name` switches to the parent's wording, which names the student and avoids pronouns.
 */
export function calibrationSentence(result: Calibration | null, name?: string): string | null {
  if (!result) return null;
  const level = [3, 2, 1].map((v) => result.levels.find((l) => l.level === v)!).find((l) => l.count >= MIN_PER_LEVEL);
  if (!level || level.accuracy === null) return null;
  const phrase = PHRASE[level.level];
  return name
    ? `When ${name} ${phrase.they}, the answer is right ${level.accuracy}% of the time.`
    : `${phrase.you}, you're right ${level.accuracy}% of the time.`;
}
