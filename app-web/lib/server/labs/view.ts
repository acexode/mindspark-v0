import "server-only";
import type { Lab } from "@/lib/content/lab-schema";
import { analysisReferences, MAX_ANALYSIS_TRIES } from "@/lib/domain/labs/analysis";
import { checkReadings } from "@/lib/domain/labs/readings";
import type { ActiveLab, AnalysisCheck, LabRow, ReadingsCheck } from "@/lib/domain/labs/types";

export interface PredictionReveal {
  optionId: string;
  correct: boolean;
  correctOptionId: string;
  explanation: string;
}

/** Everything the lab page needs to pick an experiment up where the student left it. Answer keys only once earned. */
export interface LabResume {
  seed: number;
  prediction: PredictionReveal | null;
  rows: LabRow[];
  readings: ReadingsCheck | null;
  analysis: Record<string, AnalysisCheck>;
}

export function revealPrediction(lab: Lab, optionId: string, correct: boolean): PredictionReveal {
  return { optionId, correct, correctOptionId: lab.prediction.correctOptionId, explanation: lab.prediction.explanation };
}

export function resumeState(lab: Lab, active: ActiveLab | undefined): LabResume | null {
  if (!active) return null;
  const rows = active.rows ?? [];
  const readings = rows.length > 0 ? checkReadings(lab, active.seed, rows) : null;
  const analysis: Record<string, AnalysisCheck> = {};
  if (readings?.complete && active.analysis) {
    const refs = analysisReferences(lab, active.seed, rows);
    for (const item of lab.analysis) {
      const saved = active.analysis[item.id];
      if (!saved) continue;
      const settled = saved.ok || saved.tries >= MAX_ANALYSIS_TRIES;
      const reference = refs.values[item.id];
      analysis[item.id] = {
        ok: saved.ok,
        tries: saved.tries,
        value: saved.value,
        reason: saved.ok ? "Checked." : settled ? "Checked: outside the tolerance." : `Not quite. ${item.hint}`,
        ...(settled && reference ? { reference } : {}),
      };
    }
  }
  return {
    seed: active.seed,
    prediction: active.prediction ? revealPrediction(lab, active.prediction.optionId, active.prediction.correct) : null,
    rows,
    readings,
    analysis,
  };
}
