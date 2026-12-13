import type { TheoryAttempt } from "./types";

/** A theory answer counts as a correct answer for mastery once it earns this share of its points. */
export const THEORY_PASS_SHARE = 0.6;
export const MAX_THEORY_ATTEMPTS = 200;
export const MAX_ANSWER_CHARS = 6000;

/** Each marking-guide point is one mark. Unknown or repeated indexes are dropped. */
export function cleanAwarded(awarded: readonly number[], points: number): number[] {
  return [...new Set(awarded.filter((i) => Number.isInteger(i) && i >= 0 && i < points))].sort((a, b) => a - b);
}

export function theoryScore(attempt: Pick<TheoryAttempt, "awarded" | "points">): { marks: number; outOf: number; percent: number; passed: boolean } {
  const marks = attempt.awarded.length;
  const outOf = attempt.points;
  const share = outOf === 0 ? 0 : marks / outOf;
  return { marks, outOf, percent: Math.round(share * 100), passed: share >= THEORY_PASS_SHARE };
}

/** Time to aim for on one question: the paper's minutes over the questions a candidate answers. */
export function minutesPerTheoryQuestion(paperMinutes: number, sections: ReadonlyArray<{ answer: number }>): number {
  const answered = sections.reduce((n, s) => n + s.answer, 0);
  return answered === 0 ? paperMinutes : Math.max(3, Math.round(paperMinutes / answered));
}

export function addAttempt(list: readonly TheoryAttempt[], attempt: TheoryAttempt): TheoryAttempt[] {
  return [attempt, ...list].slice(0, MAX_THEORY_ATTEMPTS);
}

export interface TheorySummary {
  attempted: number;
  /** Average share of marks over each question's latest attempt, 0–100, or null with none. */
  average: number | null;
  latestByQuestion: Map<string, TheoryAttempt>;
}

/** Per-subject summary, judged on the latest attempt at each question so a retry replaces a bad first go. */
export function summariseTheory(list: readonly TheoryAttempt[], subjectId: string): TheorySummary {
  const latestByQuestion = new Map<string, TheoryAttempt>();
  for (const a of list) if (a.subjectId === subjectId && !latestByQuestion.has(a.questionId)) latestByQuestion.set(a.questionId, a);
  const scores = [...latestByQuestion.values()].map((a) => theoryScore(a).percent);
  return {
    attempted: latestByQuestion.size,
    average: scores.length ? Math.round(scores.reduce((n, s) => n + s, 0) / scores.length) : null,
    latestByQuestion,
  };
}

/**
 * The next question to offer: never attempted first (in bank order), then the weakest latest attempt.
 * Returns null for an empty bank.
 */
export function nextTheoryQuestion(ids: readonly string[], summary: TheorySummary, skip?: string): string | null {
  const pool = ids.filter((id) => id !== skip);
  const fresh = pool.find((id) => !summary.latestByQuestion.has(id));
  if (fresh) return fresh;
  const ranked = [...pool].sort((a, b) => theoryScore(summary.latestByQuestion.get(a)!).percent - theoryScore(summary.latestByQuestion.get(b)!).percent);
  return ranked[0] ?? (ids[0] ?? null);
}
