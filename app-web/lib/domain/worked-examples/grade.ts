import type { WorkedExample } from "@/lib/content/examples-schema";

/** The verdict on one prediction, with the step it was about. Server-side: it reads the answer key. */
export type PredictGrade =
  | { ok: false; reason: "no-such-step" | "not-a-predict-step" | "no-such-option" }
  | {
      ok: true;
      correct: boolean;
      picked: string;
      correctOptionId: string;
      /** The step's own line and reason: shown after the pick, right or wrong. */
      math: string;
      why: string;
      /** The misconception the wrong pick points to, when the content maps one. */
      misconceptionId: string | null;
    };

export function gradePrediction(example: WorkedExample, stepIndex: number, optionId: string): PredictGrade {
  const step = Number.isInteger(stepIndex) ? example.steps[stepIndex] : undefined;
  if (!step) return { ok: false, reason: "no-such-step" };
  const predict = step.predict;
  if (!predict) return { ok: false, reason: "not-a-predict-step" };
  if (!predict.options.some((o) => o.id === optionId)) return { ok: false, reason: "no-such-option" };
  const correct = optionId === predict.correctOptionId;
  return {
    ok: true,
    correct,
    picked: optionId,
    correctOptionId: predict.correctOptionId,
    math: step.math,
    why: step.why,
    misconceptionId: correct ? null : (predict.optionMisconceptions?.[optionId] ?? null),
  };
}
