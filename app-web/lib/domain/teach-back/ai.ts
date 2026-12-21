import { z } from "zod";
import { quoteAppears } from "./text";
import type { IncorrectStatement, Marking, PointResult, TeachBackSpec } from "./types";

/**
 * AI marking: the model says, per key point, covered / partly / missing with a quote from the answer as evidence,
 * and lists incorrect statements with a correction. The code then checks every quote against the answer and
 * computes the coverage itself; the model never gives a score.
 */
const status = z.preprocess((v) => (typeof v === "string" ? v.trim().toLowerCase() : v), z.enum(["covered", "partly", "missing"]));
const text = z.string().trim().max(400);

export const aiMarkingSchema = z.object({
  points: z
    .array(z.object({ id: z.string().trim().min(1).max(10), status, quote: text.nullish() }))
    .min(1)
    .max(9),
  incorrect: z
    .array(z.object({ quote: text.min(2), correction: text.min(4), keyPoint: z.string().trim().max(10).nullish() }))
    .max(6)
    .default([]),
  /** One follow-up question on the biggest gap, in the model's words. Optional. */
  followUp: z.string().trim().min(8).max(240).nullish(),
});

export type AiMarking = z.infer<typeof aiMarkingSchema>;

export function markingSystem(audience: string): string {
  return [
    "You are a patient tutor checking a student's explanation of a lesson. The student was asked to explain it as if to " + `${audience}.`,
    "Judge ONLY against the key points listed and the lesson text given. Do not expect anything the lesson did not teach.",
    "For each key point say \"covered\" (clearly explained, in any words), \"partly\" (touched on but incomplete or vague) or \"missing\".",
    "For covered or partly, give \"quote\": the exact words from the student's answer that show it, copied character for character. If you cannot quote it, it is missing.",
    "List incorrect statements in \"incorrect\": the exact words quoted from the answer, a short correction in plain English, and the key point id it belongs to. Do not list spelling or grammar slips, and do not list things that are merely missing.",
    "Only list a statement that is actually false or would lead to a wrong answer. A correct step, a correct result, or an informal but valid way of saying something (for example \"move the 5 to the other side\") is never incorrect. If it is only incomplete or loosely worded, mark the key point partly instead.",
    "A method that differs from the lesson but is mathematically valid is not incorrect.",
    "Give \"followUp\": one short question that would help the student explain the biggest missing point, without giving the answer away.",
    'Shape: {"points":[{"id":"kp1","status":"covered","quote":"..."}],"incorrect":[{"quote":"...","correction":"...","keyPoint":"kp2"}],"followUp":"..."}',
  ].join("\n");
}

export function markingPrompt(spec: Pick<TeachBackSpec, "prompt" | "points">, lesson: string): string {
  const points = spec.points.map((p) => `${p.id}: ${p.text}`).join("\n");
  return [`The question the student answered:\n${spec.prompt}`, `Key points:\n${points}`, lesson ? `Lesson text:\n${lesson}` : ""]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * The model's marking, checked against the answer, merged with the quick check:
 * - a point the model calls covered without a quote found in the answer is downgraded to partly;
 * - a point the model missed but the quick check found is partly (the words are there; the model was not convinced);
 * - incorrect statements whose quote is not in the answer are dropped; the written common errors are kept.
 */
export function mergeMarking(spec: Pick<TeachBackSpec, "points">, answer: string, baseline: Marking, ai: AiMarking): Marking {
  const points: PointResult[] = spec.points.map((point) => {
    const base = baseline.points.find((p) => p.id === point.id);
    const said = ai.points.find((p) => p.id === point.id);
    if (!said) return base ?? { id: point.id, status: "missing" };
    const quoted = said.quote && quoteAppears(answer, said.quote) ? said.quote : undefined;
    let next = said.status;
    if (next === "covered" && !quoted) next = "partly";
    if (next === "missing" && base?.status === "covered") next = "partly";
    const evidence = quoted ?? (next !== "missing" ? base?.evidence : undefined);
    return evidence ? { id: point.id, status: next, evidence } : { id: point.id, status: next };
  });

  const ids = new Set(spec.points.map((p) => p.id));
  const incorrect: IncorrectStatement[] = ai.incorrect
    .filter((wrong) => quoteAppears(answer, wrong.quote))
    .map((wrong) => ({
      text: wrong.quote,
      correction: wrong.correction,
      ...(wrong.keyPoint && ids.has(wrong.keyPoint) ? { keyPoint: wrong.keyPoint } : {}),
    }));
  for (const written of baseline.incorrect) {
    const already = incorrect.some((i) => i.correction === written.correction || (written.keyPoint && i.keyPoint === written.keyPoint && i.text === written.text));
    if (!already) incorrect.push(written);
  }
  return { mode: "ai", points, incorrect };
}
