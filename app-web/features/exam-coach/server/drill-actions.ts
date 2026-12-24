"use server";

import { randomUUID } from "node:crypto";
import { closeDrill, DRILL_PACE_MAX, DRILL_PACE_MIN, markDrill, openDrill } from "@/lib/domain/exam-analytics/drill";
import { localDate } from "@/lib/domain/student/activity";
import { seededRng, shuffled } from "@/lib/domain/utme/random";
import type { ExamPracticeFeedback } from "@/lib/server/exams/feedback";
import { ssceAccess } from "@/lib/server/ssce/access";
import { ssceStateOf } from "@/lib/server/ssce/record";
import { updateProfile } from "@/lib/server/profile/store";
import { answerObjective, openObjectiveSet, type ObjectiveSet } from "@/features/ssce/server/practice-actions";
import { answerPractice } from "@/features/utme/server/practice-actions";
import { utmeAccess } from "@/lib/server/utme/access";
import { publicQuestions, subjectPool } from "@/lib/server/utme/bank";
import { answeredSet } from "@/lib/server/utme/service";

const DRILL_SIZE = 10;

export type DrillOpened = { ok: true; drillId: string; set: ObjectiveSet } | { ok: false; message: string };
export type DrillAnswered = { ok: true; feedback: ExamPracticeFeedback } | { ok: false; message: string };

/**
 * Ten JAMB-style questions in one of the student's UTME subjects for a timed drill, unseen first. Passage groups
 * stay out of a short set. Answers go through the ordinary UTME practice action, so they count like any practice.
 */
export async function openUtmeDrill(subjectId: string): Promise<DrillOpened> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!access.profile.utme?.subjectIds.includes(subjectId)) return { ok: false, message: "That subject is not one of yours." };
  const pool = subjectPool(subjectId).filter((q) => !q.passageId);
  if (pool.length === 0) return { ok: false, message: "No questions for this subject yet." };
  const seen = answeredSet(access.profile);
  const mixed = shuffled(pool, seededRng(`drill:${subjectId}:${Date.now()}`));
  const ordered = [...mixed.filter((q) => !seen.has(q.id)), ...mixed.filter((q) => seen.has(q.id))];
  const set = publicQuestions(ordered.slice(0, DRILL_SIZE).map((q) => q.id));
  const drillId = randomUUID();
  await updateProfile((p) => (p.utme ? { ...p, utme: openDrill(p.utme, { id: drillId, subjectId, questionIds: set.questions.map((q) => q.id) }) } : p));
  return { ok: true, drillId, set };
}

/** WAEC/NECO drills use the objective practice set for the subject. */
export async function openSsceDrill(subjectId: string): Promise<DrillOpened> {
  const opened = await openObjectiveSet(subjectId);
  if (!opened.ok) return opened;
  const drillId = randomUUID();
  const questionIds = opened.set.questions.map((q) => q.id);
  await updateProfile((p) => ({ ...p, ssce: openDrill(ssceStateOf(p), { id: drillId, subjectId, questionIds }) }));
  return { ok: true, drillId, set: opened.set };
}

/** Grades an answer as ordinary practice, then writes its mark down on the drill. */
export async function answerUtmeDrill(drillId: string, questionId: string, optionId: string, confidence?: number): Promise<DrillAnswered> {
  const answer = await answerPractice(questionId, optionId, confidence);
  if (answer.ok) await updateProfile((p) => (p.utme ? { ...p, utme: markDrill(p.utme, drillId, questionId, answer.feedback.correct) } : p));
  return answer;
}

export async function answerSsceDrill(drillId: string, questionId: string, optionId: string, confidence?: number): Promise<DrillAnswered> {
  const answer = await answerObjective(questionId, optionId, confidence);
  if (answer.ok) await updateProfile((p) => (p.ssce ? { ...p, ssce: markDrill(p.ssce, drillId, questionId, answer.feedback.correct) } : p));
  return answer;
}

const pace = (seconds: unknown): number | null =>
  typeof seconds === "number" && Number.isFinite(seconds) ? Math.min(DRILL_PACE_MAX, Math.max(DRILL_PACE_MIN, Math.round(seconds))) : null;

/**
 * A timed drill was finished: keep the day, subject, pace and score, so the study plan shows today's suggestion as
 * done and the history says how it went. The score is counted here from the answers marked during the drill; the
 * browser says only which drill it was and the pace on its clock.
 */
export async function finishUtmeDrill(drillId: string, seconds: number): Promise<{ ok: boolean }> {
  const access = await utmeAccess();
  const s = pace(seconds);
  if (!access.ok || s === null) return { ok: false };
  let ok = false;
  await updateProfile((p) => {
    const utme = p.utme && closeDrill(p.utme, drillId, localDate(), s);
    ok = Boolean(utme);
    return utme ? { ...p, utme } : p;
  });
  return { ok };
}

export async function finishSsceDrill(drillId: string, seconds: number): Promise<{ ok: boolean }> {
  const access = await ssceAccess();
  const s = pace(seconds);
  if (!access.ok || s === null) return { ok: false };
  let ok = false;
  await updateProfile((p) => {
    const ssce = p.ssce && closeDrill(p.ssce, drillId, localDate(), s);
    ok = Boolean(ssce);
    return ssce ? { ...p, ssce } : p;
  });
  return { ok };
}
