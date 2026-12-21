import "server-only";
import { getWorkedExample } from "@/lib/content/loader";
import { misconceptionNoteFor } from "@/lib/content/misconception-note";
import { subtopicOfExample } from "@/lib/content/examples-schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { gradePrediction } from "@/lib/domain/worked-examples/grade";
import type { PredictOutcome } from "@/lib/domain/worked-examples/walkthrough";

export type PredictResult = { ok: true; outcome: PredictOutcome } | { ok: false; message: string };
export type FinishResult = { ok: true; check: string } | { ok: false; message: string };

/** Where evidence goes; the action passes the real log, tests a list. */
export type EvidenceSink = (events: EvidenceEvent[]) => Promise<void>;

const GONE = "This worked example is no longer available. Reload the page to see the latest version.";

function exampleFor(exampleId: unknown) {
  if (typeof exampleId !== "string" || exampleId.length > 200) return null;
  return getWorkedExample(exampleId);
}

/**
 * Checks one prediction against the answer key and records it. The verdict comes back with the step's own line
 * and reason, and, for a wrong pick the content maps to a misconception, the catalogue's student-facing note.
 * Nothing about mastery changes: a walkthrough is evidence, not a mark.
 */
export async function checkExamplePrediction(
  input: { exampleId: unknown; step: unknown; optionId: unknown },
  record: EvidenceSink,
  now = new Date(),
): Promise<PredictResult> {
  const example = exampleFor(input.exampleId);
  if (!example) return { ok: false, message: GONE };
  if (typeof input.step !== "number" || typeof input.optionId !== "string") return { ok: false, message: "Pick one of the four options first." };

  const graded = gradePrediction(example, input.step, input.optionId);
  if (!graded.ok) return { ok: false, message: graded.reason === "no-such-option" ? "Pick one of the four options first." : GONE };

  const sub = subtopicOfExample(example.id);
  await record([{ k: "worked-example", at: now.toISOString(), sub, ex: example.id, act: "predict", step: input.step, ok: graded.correct, opt: graded.picked }]);

  const note = graded.misconceptionId ? misconceptionNoteFor(graded.misconceptionId, sub, { skipOwn: true }) : null;
  return {
    ok: true,
    outcome: {
      picked: graded.picked,
      correct: graded.correct,
      correctOptionId: graded.correctOptionId,
      math: graded.math,
      why: graded.why,
      ...(note ? { misconception: note } : {}),
    },
  };
}

/** The last step is on screen: record it, and send the check that closes the example. */
export async function finishExampleWalk(exampleId: unknown, record: EvidenceSink, now = new Date()): Promise<FinishResult> {
  const example = exampleFor(exampleId);
  if (!example) return { ok: false, message: GONE };
  await record([{ k: "worked-example", at: now.toISOString(), sub: subtopicOfExample(example.id), ex: example.id, act: "end" }]);
  return { ok: true, check: example.check };
}
