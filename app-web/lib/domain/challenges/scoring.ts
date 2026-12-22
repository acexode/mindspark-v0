import type { Challenge } from "@/lib/content/challenge-schema";
import { stageMarks } from "./grade";
import { attemptsFor, stageRecord, totals } from "./state";
import type { ActiveChallenge, ChallengeAttempt, ChallengeState, XpBreakdown } from "./types";

/**
 * Scoring a finished challenge. Marks come only from the stages; hints never touch them. XP is separate:
 *  - accuracy: up to 50, in proportion to the marks;
 *  - 15 for finishing without a hint, at 50% or more (so skipping hints to collect the bonus never pays on its own);
 *  - up to 10 for the closing explanation, in proportion to its coverage;
 *  - 4 off for each hint opened; a run is never worth less than 0.
 * Only the improvement on the student's best run is added to their XP, so replaying a challenge with answers they
 * now know earns nothing new. Mastery counts the first finish only, for the same reason.
 */
export const CHALLENGE_XP = { accuracy: 50, noHints: 15, explanation: 10, hintCost: 4 } as const;
export const NO_HINT_MIN_PERCENT = 50;
/** A concept counts as shown when its stages earned this share of their marks. */
export const CONCEPT_PASS = 0.6;

export function challengeXp(input: { earned: number; outOf: number; hints: number; explanation: number | null }, bestBefore = 0): XpBreakdown {
  const share = input.outOf > 0 ? input.earned / input.outOf : 0;
  const accuracy = Math.round(CHALLENGE_XP.accuracy * share);
  const noHints = input.hints === 0 && share * 100 >= NO_HINT_MIN_PERCENT ? CHALLENGE_XP.noHints : 0;
  const explanation = input.explanation === null ? 0 : Math.round((CHALLENGE_XP.explanation * Math.max(0, Math.min(100, input.explanation))) / 100);
  const hintCost = CHALLENGE_XP.hintCost * input.hints;
  const total = Math.max(0, accuracy + noHints + explanation - hintCost);
  return { accuracy, noHints, explanation, hintCost, total, awarded: Math.max(0, total - bestBefore) };
}

/** Each concept the challenge uses, and whether the stages that use it earned enough of their marks. */
export function conceptResults(challenge: Pick<Challenge, "stages">, active: ActiveChallenge | undefined): Array<{ subtopicId: string; correct: boolean; earned: number; outOf: number }> {
  const byConcept = new Map<string, { earned: number; outOf: number }>();
  for (const stage of challenge.stages) {
    const r = stageRecord(active, stage.id);
    for (const id of stage.conceptIds) {
      const sum = byConcept.get(id) ?? { earned: 0, outOf: 0 };
      byConcept.set(id, { earned: sum.earned + r.earned, outOf: sum.outOf + stageMarks(stage) });
    }
  }
  return [...byConcept].map(([subtopicId, s]) => ({ subtopicId, ...s, correct: s.outOf > 0 && s.earned / s.outOf >= CONCEPT_PASS }));
}

/** Every subtopic a challenge uses, in the order its stages first use them. */
export function challengeConcepts(challenge: Pick<Challenge, "stages">): string[] {
  return [...new Set(challenge.stages.flatMap((s) => s.conceptIds))];
}

/** The finished attempt, scored against the student's earlier runs. Pure; the caller checks every stage is settled. */
export function scoreAttempt(challenge: Challenge, active: ActiveChallenge, state: ChallengeState, now: string): ChallengeAttempt {
  const t = totals(challenge, active);
  const earlier = attemptsFor(state, challenge.id);
  const bestBefore = earlier.reduce((best, a) => Math.max(best, a.xp.total), 0);
  const explanation = active.explanation ? active.explanation.coverage : null;
  const stages: ChallengeAttempt["stages"] = {};
  for (const stage of challenge.stages) stages[stage.id] = { earned: stageRecord(active, stage.id).earned, outOf: stageMarks(stage) };
  return {
    challengeId: challenge.id,
    at: now,
    earned: t.earned,
    outOf: t.outOf,
    percent: t.percent,
    hints: t.hints,
    explanation,
    xp: challengeXp({ earned: t.earned, outOf: t.outOf, hints: t.hints, explanation }, bestBefore),
    countedForMastery: earlier.length === 0,
    stages,
  };
}
