"use server";

import { getQuestionById } from "@/lib/content/loader";
import type { SubmittedAnswer } from "@/lib/domain/assessment/grading";
import { answerProbe, startCheck } from "@/lib/domain/misconceptions/check";
import { answerFollowUp, markGuided, snooze } from "@/lib/domain/misconceptions/followup";
import { readMisconceptionMap } from "@/lib/domain/misconceptions/summary";
import type { MisconceptionState, StatusChange } from "@/lib/domain/misconceptions/types";
import { localDate } from "@/lib/domain/student/activity";
import { submitAnswer, type AnswerContext, type AnswerResult } from "@/features/learning/server/answer-actions";
import { logEvidence } from "@/lib/server/evidence/store";
import { getMisconception, probePool } from "@/lib/server/misconceptions/catalogue";
import { statusEvents } from "@/lib/server/misconceptions/record";
import { agendaFor, misconceptionFor, patternsOf, probesFor, type PatternSummary } from "@/lib/server/misconceptions/service";
import { currentSessionId, readProfileOrDefault, updateProfile } from "@/lib/server/profile/store";

const ID = /^(sec|ug)\.[a-z0-9-]+\.mc\.[a-z0-9-]+$/;

export interface PatternCard {
  pattern: PatternSummary;
  /** The check was started and not finished. */
  resume: boolean;
  minutes: number;
}

/** The suspicion to offer at the end of a session, if there is one. Read only: nothing changes by asking. */
export async function pendingPatternCard(): Promise<PatternCard | null> {
  const profile = await readProfileOrDefault();
  const item = agendaFor(profile).find((i) => i.kind === "check" || i.kind === "finish-check");
  return item ? { pattern: item.pattern, resume: item.kind === "finish-check", minutes: item.minutes } : null;
}

/**
 * Changes one misconception's state under the profile lock. `change` gets the stored state and returns the new one
 * (or null to leave it); status changes are logged afterwards.
 */
async function changePattern<T>(
  id: string,
  change: (state: MisconceptionState, today: string) => { state: MisconceptionState; change?: StatusChange | null; result: T } | null,
): Promise<T | null> {
  if (typeof id !== "string" || !ID.test(id)) return null;
  const today = localDate();
  let outcome: { result: T; change?: StatusChange | null } | null = null;
  await updateProfile((profile) => {
    const map = readMisconceptionMap(profile.misconceptions);
    const state = map[id];
    const next = state ? change(state, today) : null;
    if (!next) return profile;
    outcome = { result: next.result, change: next.change };
    return { ...profile, misconceptions: { ...map, [id]: next.state } };
  });
  const done = outcome as { result: T; change?: StatusChange | null } | null;
  if (done?.change) await logEvidence(await currentSessionId(), statusEvents([done.change]));
  return done ? done.result : null;
}

/** "Not now": the card waits until tomorrow. */
export async function snoozePattern(id: string): Promise<void> {
  await changePattern(id, (state, today) => ({ state: snooze(state, today), result: true }));
}

/** Starts the three-question check, choosing its questions now so a reload asks the same ones. */
export async function startPatternCheck(id: string): Promise<{ ok: boolean; message?: string }> {
  const profile = await readProfileOrDefault();
  const misconception = typeof id === "string" ? misconceptionFor(profile, id) : null;
  if (!misconception) return { ok: false, message: "That pattern is not in our list any more." };
  const stored = patternsOf(profile)[id];
  if (!stored) return { ok: false, message: "There is nothing to check for this one yet." };
  const questions = probesFor(profile, misconception, stored);
  const started = await changePattern(id, (state, today) => {
    const next = startCheck(state, questions, today);
    return next ? { state: next.state, result: true } : null;
  });
  return started ? { ok: true } : { ok: false, message: "There are not enough questions to check this one yet." };
}

export type PatternAnswerResult = AnswerResult & {
  /** The check after this answer: how far along it is and, after the last question, the verdict. */
  patternCheck?: { answered: number; total: number; verdict: "confirmed" | "dismissed" | null };
  /** A follow-up's outcome. */
  followUp?: "progress" | "resolved" | "again";
  /** The pattern's status reason after this answer, in plain words. */
  patternReason?: string;
};

/** Grades as ordinary practice (mastery, notebook, evidence), then reports whether it went wrong the pattern's way. */
async function gradeForPattern(id: string, questionId: string, answer: SubmittedAnswer, context: AnswerContext) {
  const question = getQuestionById(questionId);
  if (!question || question.type !== "mcq" || !answer?.optionId) return null;
  const result = await submitAnswer(questionId, { optionId: answer.optionId }, { ...context, surface: "practice" });
  if ("error" in result) return null;
  const pattern = !result.correct && question.optionMisconceptions?.[answer.optionId] === id;
  return { result, pattern };
}

/** One answer in the check. Only the check's own questions are accepted. */
export async function answerPatternProbe(
  id: string,
  questionId: string,
  answer: SubmittedAnswer,
  context: AnswerContext = {},
): Promise<PatternAnswerResult | { error: string }> {
  const state = patternsOf(await readProfileOrDefault())[id];
  if (state?.status !== "checking" || !state.check?.questionIds.includes(questionId)) return { error: "This question is not part of the check." };
  const graded = await gradeForPattern(id, questionId, answer, context);
  if (!graded) return { error: "Choose an answer first." };
  const check = await changePattern(id, (current, today) => {
    const next = answerProbe(current, id, questionId, graded.result.correct, graded.pattern, today);
    if (!next) return null;
    const answered = next.state.check?.answers.length ?? 0;
    const progress = { answered, total: next.state.check?.questionIds.length ?? 0, verdict: next.verdict };
    return { state: next.state, change: next.change, result: { progress, reason: next.state.reason } };
  });
  // The check is a test of the habit: naming the mistake after the first probe would coach the other two.
  return { ...graded.result, misconception: undefined, ...(check ? { patternCheck: check.progress, patternReason: check.reason } : {}) };
}

/** A one-question follow-up, 3 and then 7 days after confirmation. */
export async function answerPatternFollowUp(
  id: string,
  questionId: string,
  answer: SubmittedAnswer,
  context: AnswerContext = {},
): Promise<PatternAnswerResult | { error: string }> {
  const misconception = getMisconception(id);
  if (!misconception || !probePool(misconception).some((q) => q.id === questionId)) return { error: "This question is not a follow-up for this pattern." };
  const graded = await gradeForPattern(id, questionId, answer, context);
  if (!graded) return { error: "Choose an answer first." };
  const followUp = await changePattern(id, (current, today) => {
    const next = answerFollowUp(current, id, graded.result.correct, today);
    if (!next) return null;
    const outcome: PatternAnswerResult["followUp"] = next.state.status === "resolved" ? "resolved" : graded.result.correct ? "progress" : "again";
    return { state: next.state, change: next.change, result: { outcome, reason: next.state.reason } };
  });
  return { ...graded.result, misconception: undefined, ...(followUp ? { followUp: followUp.outcome, patternReason: followUp.reason } : {}) };
}

/** The fix-it pathway's questions are done: the first follow-up is set three days on. */
export async function finishFixIt(id: string): Promise<{ ok: boolean; reason?: string }> {
  const reason = await changePattern(id, (state, today) => {
    const next = markGuided(state, today);
    return next ? { state: next, result: next.reason } : null;
  });
  return reason ? { ok: true, reason } : { ok: false };
}
