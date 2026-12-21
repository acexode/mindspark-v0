"use server";

import { getQuestionById } from "@/lib/content/loader";
import type { Passage } from "@/lib/content/schema";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import { parseConfidence } from "@/lib/domain/confidence/confidence";
import { seededRng, shuffled } from "@/lib/domain/utme/random";
import { updateProfile } from "@/lib/server/profile/store";
import { ssceAccess } from "@/lib/server/ssce/access";
import { objectivePool, publicSsceQuestions } from "@/lib/server/ssce/bank";
import { applySsceAnswer } from "@/lib/server/ssce/record";
import { logEvidence } from "@/lib/server/evidence/store";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { examPracticeFeedback, type ExamPracticeFeedback } from "@/lib/server/exams/feedback";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { answeredSet, todayIso } from "@/lib/server/utme/service";
import type { PublicPaperQuestion } from "@/lib/server/utme/bank";

const SET_SIZE = 10;

export interface ObjectiveSet {
  questions: PublicPaperQuestion[];
  passages: Record<string, Passage>;
}

/** Ten objective questions for a subject, optionally one syllabus line, unseen first. Passage groups stay out of short sets. */
export async function openObjectiveSet(subjectId: string, lineId?: string): Promise<{ ok: true; set: ObjectiveSet } | { ok: false; message: string }> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const pool = objectivePool(subjectId).filter((q) => !q.passageId && (!lineId || q.lineId === lineId));
  if (pool.length === 0) return { ok: false, message: "No objective questions for this topic yet." };
  const seen = answeredSet(access.profile);
  const mixed = shuffled(pool, seededRng(`${subjectId}:${lineId ?? ""}:${Date.now()}`));
  const ordered = [...mixed.filter((q) => !seen.has(q.id)), ...mixed.filter((q) => seen.has(q.id))];
  return { ok: true, set: publicSsceQuestions(ordered.slice(0, SET_SIZE).map((q) => q.id)) };
}

export type ObjectiveFeedback = ExamPracticeFeedback;

/** Grades one objective answer on the server and records it for mastery and the SSCE estimate. */
export async function answerObjective(questionId: string, optionId: string, confidence?: number): Promise<{ ok: true; feedback: ObjectiveFeedback } | { ok: false; message: string }> {
  const access = await ssceAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const question = getQuestionById(questionId);
  if (!question || question.type !== "mcq" || !question.correctOptionId) return { ok: false, message: "Question not found." };
  if (!/^[a-h]$/.test(optionId)) return { ok: false, message: "Invalid answer." };
  const conf = parseConfidence(confidence);
  if (!conf.ok) return { ok: false, message: "Confidence must be 1, 2 or 3." };

  const grade = gradeAnswer(question, { optionId });
  const trail: EvidenceEvent[] = [];
  await updateProfile((profile) => applySsceAnswer(profile, question, grade.correct, "p", todayIso(), { opt: optionId, conf: conf.value, into: trail }));
  await logEvidence(access.profileId, trail);
  await recordMisconceptions(access.profileId, trail);
  return {
    ok: true,
    feedback: examPracticeFeedback(question, question.correctOptionId, optionId, grade, conf.value),
  };
}
