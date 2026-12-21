import type { AnalysisContext } from "./context";
import { secondsBetween } from "./timing";
import type { PlanRow, TimePlan } from "./types";

/** Share of the paper kept back for checking flags and filling blanks, capped at REVIEW_CAP_MINUTES. */
export const REVIEW_SHARE = 0.08;
export const REVIEW_CAP_MINUTES = 10;
/** A subject's pace may stray this far from an even split, so a slow subject cannot starve the rest. */
export const PACE_MIN = 0.75;
export const PACE_MAX = 1.35;

/**
 * Minutes per subject for next time, from the paper's layout and the student's own pace. Each subject starts
 * at the student's median time per question (or an even split, if there is too little to go on), held within
 * PACE_MIN–PACE_MAX of even, then everything is scaled to fit the time less a few minutes for review.
 */
export function timePlan(ctx: AnalysisContext): TimePlan | null {
  const { input } = ctx;
  const totalSeconds = secondsBetween(input.startedAt, input.deadline);
  const questions = ctx.order.length;
  if (questions === 0 || totalSeconds <= 0) return null;
  const reviewMinutes = Math.min(REVIEW_CAP_MINUTES, Math.max(1, Math.round((totalSeconds / 60) * REVIEW_SHARE)));
  const working = totalSeconds - reviewMinutes * 60;
  const even = working / questions;

  const paces = ctx.sections.map((s) => Math.min(even * PACE_MAX, Math.max(even * PACE_MIN, s.medianSeconds ?? even)));
  const need = ctx.sections.reduce((sum, s, i) => sum + s.questions * paces[i], 0);
  const scale = need > 0 ? working / need : 1;

  const rows: PlanRow[] = ctx.sections.map((s, i) => {
    const perQuestion = paces[i] * scale;
    return {
      subjectId: s.subjectId,
      name: s.name,
      questions: s.questions,
      minutes: Math.round((s.questions * perQuestion) / 60),
      secondsPerQuestion: Math.round(perQuestion),
      usedMinutes: Math.round(s.seconds / 60),
    };
  });

  const slowest = [...rows].sort((a, b) => b.secondsPerQuestion - a.secondsPerQuestion)[0];
  const reason =
    rows.length > 1
      ? `Built from your own pace last time: ${slowest.name} gets the most time per question because it takes you longest, but no subject may take more than about a third over an even share. ${reviewMinutes} minutes stay free at the end for flagged questions and any blank.`
      : `At ${rows[0].secondsPerQuestion} seconds a question you finish with ${reviewMinutes} minutes to check flagged questions and fill any blank.`;
  return { rows, reviewMinutes, totalMinutes: Math.round(totalSeconds / 60), reason };
}
