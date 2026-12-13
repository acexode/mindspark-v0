import type { LineStats } from "@/lib/domain/utme/types";

/** Pseudo-answers at 40% added to thin evidence, so three lucky answers don't read as an A1. */
const PRIOR_ANSWERS = 10;
const PRIOR_ACCURACY = 0.4;
/** Below this many answers the estimate is shown as "not enough yet". */
export const MIN_EVIDENCE = 10;

export interface ObjectiveEstimate {
  /** 0–100, objective questions only. */
  percent: number;
  answered: number;
  enough: boolean;
  /** Weakest lines with at least 3 answers, lowest accuracy first. */
  weakest: Array<{ lineId: string; correct: number; attempts: number }>;
  reason: string;
}

/**
 * Objective accuracy for one subject, from its syllabus lines' records. It describes the objective paper
 * only; the theory paper is marked separately and carries most of the grade.
 */
export function objectiveEstimate(lineIds: readonly string[], stats: LineStats): ObjectiveEstimate {
  let correct = 0;
  let attempts = 0;
  const lines: ObjectiveEstimate["weakest"] = [];
  for (const id of lineIds) {
    const s = stats[id];
    if (!s) continue;
    correct += s.correct;
    attempts += s.attempts;
    if (s.attempts >= 3) lines.push({ lineId: id, correct: s.correct, attempts: s.attempts });
  }
  const percent = Math.round(((correct + PRIOR_ANSWERS * PRIOR_ACCURACY) / (attempts + PRIOR_ANSWERS)) * 100);
  const weakest = lines.sort((a, b) => a.correct / a.attempts - b.correct / b.attempts || b.attempts - a.attempts).slice(0, 5);
  const enough = attempts >= MIN_EVIDENCE;
  const reason = enough
    ? `From ${attempts} objective answers (${correct} right), pulled slightly toward 40% while evidence is thin.`
    : `Answer ${MIN_EVIDENCE - attempts} more objective question${MIN_EVIDENCE - attempts === 1 ? "" : "s"} for a first estimate.`;
  return { percent, answered: attempts, enough, weakest, reason };
}
