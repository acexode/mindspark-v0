"use server";

import { randomInt } from "node:crypto";
import { isObservation } from "@/lib/content/lab-schema";
import { getLab } from "@/lib/content/labs";
import { getSubject } from "@/lib/content/loader";
import { limitLine } from "@/lib/domain/ai-usage/wording";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { analysisReferences, checkAnalysisItem, MAX_ANALYSIS_TRIES } from "@/lib/domain/labs/analysis";
import { writtenAnswerProblem, type ConclusionAnswer } from "@/lib/domain/labs/conclusion";
import { finishProblem, markLab } from "@/lib/domain/labs/finish";
import { asStarted } from "@/lib/domain/labs/earlier";
import { checkReadings, cleanRows } from "@/lib/domain/labs/readings";
import { labStateOf, startLab, withAnalysis, withPrediction, withReadings } from "@/lib/domain/labs/state";
import type { AnalysisCheck, ReadingsCheck } from "@/lib/domain/labs/types";
import type { AiMarking } from "@/lib/domain/ssce/ai-marking";
import { MAX_SEED } from "@/lib/domain/simulations/random";
import { markTheoryAnswer } from "@/lib/server/ai/theory-marking";
import { logEvidence } from "@/lib/server/evidence/store";
import { applyLabResult } from "@/lib/server/labs/record";
import { revealPrediction, type PredictionReveal } from "@/lib/server/labs/view";
import { currentSessionId, readProfile, updateProfile } from "@/lib/server/profile/store";
import { todayIso } from "@/lib/server/utme/service";

type Result<T> = ({ ok: true } & T) | { ok: false; message: string };

const NOT_FOUND = { ok: false as const, message: "That experiment is not available." };

async function activeFor(labId: string) {
  const profile = await readProfile();
  return profile ? labStateOf(profile).active[labId] : undefined;
}

/** Starts an experiment with a new bench (fresh seed), or keeps the one in progress unless `restart` is asked. */
export async function beginLab(labId: string, restart = false): Promise<Result<{ seed: number }>> {
  const lab = getLab(labId);
  if (!lab) return NOT_FOUND;
  const seed = randomInt(1, MAX_SEED);
  const profile = await updateProfile((p) => ({ ...p, labs: startLab(labStateOf(p), labId, seed, new Date().toISOString(), restart) }));
  const active = labStateOf(profile).active[labId];
  return active ? { ok: true, seed: active.seed } : { ok: false, message: "The experiment could not start. Try again." };
}

/** The prediction, made before the bench opens. The first one stands; the answer and its reason come back with it. */
export async function predictLab(labId: string, optionId: string): Promise<Result<{ reveal: PredictionReveal }>> {
  const lab = getLab(labId);
  if (!lab) return NOT_FOUND;
  if (!lab.prediction.options.some((o) => o.id === optionId)) return { ok: false, message: "Pick one of the options." };
  if (!(await activeFor(labId))) return { ok: false, message: "Start the experiment first." };
  const profile = await updateProfile((p) => ({ ...p, labs: withPrediction(labStateOf(p), labId, optionId, optionId === lab.prediction.correctOptionId) }));
  const kept = labStateOf(profile).active[labId]?.prediction;
  return kept ? { ok: true, reveal: revealPrediction(lab, kept.optionId, kept.correct) } : { ok: false, message: "Start the experiment first." };
}

/** Checks the results table against this attempt's bench and keeps it. */
export async function checkLabReadings(labId: string, rawRows: unknown): Promise<Result<{ check: ReadingsCheck }>> {
  const today = getLab(labId);
  if (!today || isObservation(today)) return NOT_FOUND;
  const active = await activeFor(labId);
  if (!active?.prediction) return { ok: false, message: "Make your prediction first." };
  const lab = asStarted(today, active);
  const rows = cleanRows(rawRows, lab);
  const check = checkReadings(lab, active.seed, rows);
  await updateProfile((p) => ({ ...p, labs: withReadings(labStateOf(p), labId, rows, { ok: check.ok, total: check.total, complete: check.complete }) }));
  return { ok: true, check };
}

/** One value the student worked out (gradient, g, mean titre…), checked against their readings or the accepted value. */
export async function checkLabAnalysis(labId: string, itemId: string, value: number): Promise<Result<{ result: AnalysisCheck }>> {
  const today = getLab(labId);
  if (!today || isObservation(today)) return NOT_FOUND;
  const item = today.analysis.find((a) => a.id === itemId);
  if (!item) return NOT_FOUND;
  if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, message: "Enter a number." };
  const active = await activeFor(labId);
  if (!active?.readings?.complete) return { ok: false, message: "Finish your results table first." };
  const saved = active.analysis?.[itemId];
  if (saved && (saved.ok || saved.tries >= MAX_ANALYSIS_TRIES)) return { ok: false, message: "You have already settled this value." };

  const refs = analysisReferences(asStarted(today, active), active.seed, active.rows ?? []);
  const result = checkAnalysisItem(item, value, refs.values[itemId] ?? null, saved?.tries ?? 0, refs.ownResult);
  if (result.tries > (saved?.tries ?? 0)) {
    await updateProfile((p) => ({ ...p, labs: withAnalysis(labStateOf(p), labId, itemId, { value, ok: result.ok, tries: result.tries }) }));
  }
  return { ok: true, result };
}

export interface ConclusionKey {
  /** Written questions: the guide points and the model answer. */
  written: Record<string, { guide: string[]; modelAnswer: string }>;
  /** Multiple-choice questions: the right option and why. */
  choice: Record<string, { correctOptionId: string; explanation: string }>;
}

/** Releases the marking guides and answers, only once every conclusion has an answer. */
export async function revealLabKey(labId: string, answers: Record<string, string>): Promise<Result<{ key: ConclusionKey }>> {
  const lab = getLab(labId);
  if (!lab) return NOT_FOUND;
  const problem = finishProblem(await activeFor(labId));
  if (problem) return { ok: false, message: problem };
  const key: ConclusionKey = { written: {}, choice: {} };
  for (const q of lab.conclusion) {
    const given = typeof answers?.[q.id] === "string" ? answers[q.id] : "";
    if (q.kind === "mcq") {
      if (!q.options.some((o) => o.id === given)) return { ok: false, message: "Answer every question first." };
      key.choice[q.id] = { correctOptionId: q.correctOptionId, explanation: q.explanation };
    } else {
      const issue = writtenAnswerProblem(given);
      if (issue) return { ok: false, message: issue };
      key.written[q.id] = { guide: q.guide, modelAnswer: q.modelAnswer };
    }
  }
  return { ok: true, key };
}

/** Asks an online model which guide points a written conclusion earns. A suggestion only: the student saves the ticks. */
export async function suggestLabMarks(labId: string, questionId: string, answer: string): Promise<Result<{ marking: AiMarking }>> {
  const lab = getLab(labId);
  const q = lab?.conclusion.find((c) => c.id === questionId);
  if (!lab || !q || q.kind !== "short") return NOT_FOUND;
  const problem = finishProblem(await activeFor(labId)) ?? writtenAnswerProblem(answer);
  if (problem) return { ok: false, message: problem };
  const subject = getSubject(lab.subjectId)?.name ?? "Science";
  const { marking, limited } = await markTheoryAnswer({ subject: `${subject} practical`, stem: q.prompt, guide: q.guide, answer: answer.trim() }, "lab-marking");
  if (!marking && limited) return { ok: false, message: limitLine(limited, "theory") };
  if (!marking) return { ok: false, message: "The online marker did not answer. Mark it yourself against the guide." };
  return { ok: true, marking };
}

export interface LabFinish {
  percent: number;
  passed: boolean;
  readings: { ok: number; total: number };
  analysis: { earned: number; outOf: number };
  conclusion: { marks: number; outOf: number };
}

/** Marks the experiment on the server, keeps it, and counts it towards mastery of the linked subtopics. */
export async function finishLabAttempt(labId: string, answers: Record<string, ConclusionAnswer>, method: "self" | "ai"): Promise<Result<{ finish: LabFinish }>> {
  const lab = getLab(labId);
  if (!lab) return NOT_FOUND;
  const active = await activeFor(labId);
  const problem = finishProblem(active);
  if (problem || !active) return { ok: false, message: problem ?? "Start the experiment first." };

  const safe: Record<string, ConclusionAnswer> = {};
  for (const q of lab.conclusion) {
    const given = answers?.[q.id];
    if (given && typeof given.answer === "string") safe[q.id] = { answer: given.answer.slice(0, 4000), awarded: Array.isArray(given.awarded) ? given.awarded : [] };
  }
  const result = markLab(lab, active, safe, method === "ai" ? "ai" : "self", new Date().toISOString());
  const trail: EvidenceEvent[] = [];
  await updateProfile((p) => (labStateOf(p).active[labId]?.seed === active.seed ? applyLabResult(p, lab, result.attempt, result.passed, todayIso(), trail) : p));
  await logEvidence(await currentSessionId(), trail);
  const { percent, readings, analysis, conclusion } = result.attempt;
  return { ok: true, finish: { percent, passed: result.passed, readings, analysis, conclusion } };
}
