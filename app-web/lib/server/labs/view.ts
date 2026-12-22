import "server-only";
import { isObservation, type Lab, type MeasurementLab } from "@/lib/content/lab-schema";
import { analysisReferences, MAX_ANALYSIS_TRIES } from "@/lib/domain/labs/analysis";
import { checkReadings } from "@/lib/domain/labs/readings";
import { checkNaming, saltFor, type NamingCheck } from "@/lib/domain/labs/naming";
import { NAMING_PARTS, type ActiveLab, type AnalysisCheck, type LabRow, type NamingPart, type PredictionReveal, type ReadingsCheck, type TestRecord } from "@/lib/domain/labs/types";
import { checkNotebook } from "@/lib/domain/simulations/salt-analysis/check";

export type { PredictionReveal };

/** Everything the lab page needs to pick an experiment up where the student left it. Answer keys only once earned. */
export interface LabResume {
  seed: number;
  prediction: PredictionReveal | null;
  rows: LabRow[];
  readings: ReadingsCheck | null;
  analysis: Record<string, AnalysisCheck>;
  /** Observation practicals: the notebook as last checked, and the salt as named so far. */
  notebook: TestRecord[];
  naming: Partial<Record<NamingPart, NamingCheck>>;
}

export function revealPrediction(lab: Lab, optionId: string, correct: boolean): PredictionReveal {
  return { optionId, correct, correctOptionId: lab.prediction.correctOptionId, explanation: lab.prediction.explanation };
}

export function resumeState(lab: Lab, active: ActiveLab | undefined): LabResume | null {
  if (!active) return null;
  const common = { seed: active.seed, prediction: active.prediction ? revealPrediction(lab, active.prediction.optionId, active.prediction.correct) : null };
  return isObservation(lab) ? { ...common, rows: [], analysis: {}, ...observationState(saltFor(lab.setup, active.seed), active) } : { ...common, notebook: [], naming: {}, ...measurementState(lab, active) };
}

function observationState(salt: ReturnType<typeof saltFor>, active: ActiveLab): Pick<LabResume, "notebook" | "readings" | "naming"> {
  const notebook = active.notebook ?? [];
  const readings = notebook.length > 0 ? checkNotebook(salt, notebook, active.missed) : null;
  const naming: LabResume["naming"] = {};
  for (const part of NAMING_PARTS) {
    const saved = active.naming?.[part];
    if (saved) naming[part] = checkNaming(salt, part, saved.value, saved.tries - 1);
  }
  return { notebook, readings, naming };
}

function measurementState(lab: MeasurementLab, active: ActiveLab): Pick<LabResume, "rows" | "readings" | "analysis"> {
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
  return { rows, readings, analysis };
}
