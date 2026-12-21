import type { Lab } from "@/lib/content/lab-schema";
import { analysisMarks } from "./analysis";
import { conclusionTotal, markConclusions, type ConclusionAnswer, type ConclusionMark } from "./conclusion";
import { labPercent, labPassed } from "./state";
import type { ActiveLab, LabAttempt } from "./types";

export interface LabResult {
  attempt: LabAttempt;
  marks: ConclusionMark[];
  passed: boolean;
}

/** Why an experiment cannot be finished yet, or null when it can. */
export function finishProblem(active: ActiveLab | undefined): string | null {
  if (!active) return "Start the experiment first.";
  if (!active.prediction) return "Make your prediction first.";
  if (!active.readings?.complete) return "Finish your results table first: every reading checked and right.";
  return null;
}

/**
 * Marks a finished experiment: the readings as last checked, the analysis values (one mark each, half on a second
 * try), and the conclusion questions. The prediction is recorded but never marked. Pure; the caller has checked
 * `finishProblem` and writes the attempt.
 */
export function markLab(lab: Lab, active: ActiveLab, answers: Readonly<Record<string, ConclusionAnswer | undefined>>, method: "self" | "ai", now: string): LabResult {
  const marks = markConclusions(lab.conclusion, answers);
  const readings = { ok: active.readings?.ok ?? 0, total: active.readings?.total ?? 0 };
  const analysis = analysisMarks(active.analysis ?? {}, lab.analysis);
  const conclusion = conclusionTotal(marks);
  const percent = labPercent({ readings, analysis, conclusion });
  return {
    marks,
    passed: labPassed(percent),
    attempt: {
      labId: lab.id,
      at: now,
      seed: active.seed,
      predictionCorrect: active.prediction ? active.prediction.correct : null,
      readings,
      analysis,
      conclusion,
      percent,
      method,
      rows: active.rows ?? [],
    },
  };
}
