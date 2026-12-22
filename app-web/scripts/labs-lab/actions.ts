/**
 * Stand-ins for the lab's server actions, for the labs lab only: the same domain functions the server calls, on one
 * attempt kept in memory. Every experiment file is bundled in, answer keys and all, so this never ships with the app.
 */
import { isObservation, type Lab } from "@/lib/content/lab-schema";
import { analysisReferences, checkAnalysisItem } from "@/lib/domain/labs/analysis";
import type { ConclusionAnswer } from "@/lib/domain/labs/conclusion";
import { markLab } from "@/lib/domain/labs/finish";
import { checkNaming, saltFor } from "@/lib/domain/labs/naming";
import { checkReadings, cleanRows } from "@/lib/domain/labs/readings";
import { emptyLabState, startLab, withAnalysis, withNaming, withNotebook, withPrediction, withReadings } from "@/lib/domain/labs/state";
import type { LabState, NamingPart } from "@/lib/domain/labs/types";
import { checkNotebook, cleanRecords } from "@/lib/domain/simulations/salt-analysis/check";

export const bench: { lab: Lab | null; state: LabState; seed: number } = { lab: null, state: emptyLabState(), seed: 1 };

const active = () => bench.state.active[bench.lab!.id];

export async function beginLab(id: string, restart = false) {
  bench.state = startLab(bench.state, id, bench.seed, new Date().toISOString(), restart);
  return { ok: true as const, seed: bench.seed };
}
export async function predictLab(id: string, optionId: string) {
  const key = bench.lab!.prediction;
  bench.state = withPrediction(bench.state, id, optionId, optionId === key.correctOptionId);
  return { ok: true as const, reveal: { optionId, correct: optionId === key.correctOptionId, correctOptionId: key.correctOptionId, explanation: key.explanation } };
}
export async function checkLabReadings(id: string, raw: unknown) {
  const lab = bench.lab!;
  if (isObservation(lab)) return { ok: false as const, message: "Not a measurement." };
  const rows = cleanRows(raw, lab);
  const check = checkReadings(lab, bench.seed, rows);
  bench.state = withReadings(bench.state, id, rows, check);
  return { ok: true as const, check };
}
export async function checkLabAnalysis(id: string, itemId: string, value: number) {
  const lab = bench.lab!;
  if (isObservation(lab)) return { ok: false as const, message: "Not a measurement." };
  const refs = analysisReferences(lab, bench.seed, active().rows ?? []);
  const result = checkAnalysisItem(lab.analysis.find((a) => a.id === itemId)!, value, refs.values[itemId] ?? null, active().analysis?.[itemId]?.tries ?? 0, refs.ownResult);
  bench.state = withAnalysis(bench.state, id, itemId, { value, ok: result.ok, tries: result.tries });
  return { ok: true as const, result };
}
export async function checkLabNotebook(id: string, raw: unknown) {
  const lab = bench.lab!;
  if (!isObservation(lab)) return { ok: false as const, message: "Not a notebook." };
  const records = cleanRecords(raw);
  const { missed, ...check } = checkNotebook(saltFor(lab.setup, bench.seed), records, active().missed);
  bench.state = withNotebook(bench.state, id, records, { ...check, missed });
  return { ok: true as const, check };
}
export async function nameSalt(id: string, part: NamingPart, value: string) {
  const lab = bench.lab!;
  if (!isObservation(lab)) return { ok: false as const, message: "Not a notebook." };
  const result = checkNaming(saltFor(lab.setup, bench.seed), part, value, active().naming?.[part]?.tries ?? 0);
  bench.state = withNaming(bench.state, id, part, { value, ok: result.ok, tries: result.tries });
  return { ok: true as const, result };
}
export async function revealLabKey() {
  const written: Record<string, { guide: string[]; modelAnswer: string }> = {};
  const choice: Record<string, { correctOptionId: string; explanation: string }> = {};
  for (const q of bench.lab!.conclusion) {
    if (q.kind === "mcq") choice[q.id] = { correctOptionId: q.correctOptionId, explanation: q.explanation };
    else written[q.id] = { guide: q.guide, modelAnswer: q.modelAnswer };
  }
  return { ok: true as const, key: { written, choice } };
}
export async function suggestLabMarks() {
  return { ok: false as const, message: "No model here." };
}
export async function finishLabAttempt(_id: string, answers: Record<string, ConclusionAnswer>) {
  const { attempt, passed } = markLab(bench.lab!, active(), answers, "self", new Date().toISOString());
  return { ok: true as const, finish: { percent: attempt.percent, passed, readings: attempt.readings, analysis: attempt.analysis, conclusion: attempt.conclusion } };
}
