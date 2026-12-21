"use server";

import { getQuestionById } from "@/lib/content/loader";
import type { Passage } from "@/lib/content/schema";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import { parseConfidence } from "@/lib/domain/confidence/confidence";
import type { PlanFocus } from "@/lib/domain/utme/plan";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { examPracticeFeedback, type ExamPracticeFeedback } from "@/lib/server/exams/feedback";
import { updateProfile } from "@/lib/server/profile/store";
import { utmeAccess } from "@/lib/server/utme/access";
import { publicQuestions, type PublicPaperQuestion } from "@/lib/server/utme/bank";
import { applyGradedAnswer } from "@/lib/server/utme/record";
import { utmePacingDrill } from "@/lib/server/utme/coach";
import { buildToday, todayIso } from "@/lib/server/utme/service";

export interface TodayPayload {
  date: string;
  questions: PublicPaperQuestion[];
  passages: Record<string, Passage>;
  reviewCount: number;
  /** Questions in today's set already answered today, so a reload resumes where the student was. */
  doneIds: string[];
  focus: PlanFocus[];
}

/** Today's set, built once per day and then frozen so it does not reshuffle while the student works. */
export async function openToday(): Promise<{ ok: true; today: TodayPayload } | { ok: false; message: string }> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const state = access.profile.utme;
  if (!state?.targets) return { ok: false, message: "Take the diagnostic first so the plan knows where to start." };

  const date = todayIso();
  let set = state.todaySet?.date === date ? state.todaySet : null;
  if (!set) {
    const built = buildToday(access.profile, date, await utmePacingDrill(access.profileId, access.profile, date));
    if (!built) return { ok: false, message: "No plan yet." };
    set = { date, questionIds: built.questionIds, reviewCount: built.reviewCount, focus: built.focus };
    const fresh = set;
    // Another tab may have frozen today's set a moment ago: keep theirs, so both show the same questions.
    const saved = await updateProfile((profile) => {
      const now = profile.utme;
      if (!now || now.todaySet?.date === date) return profile;
      return { ...profile, utme: { ...now, todaySet: fresh, planDays: { ...now.planDays, [date]: { assigned: fresh.questionIds.length, done: now.planDays[date]?.done ?? 0 } } } };
    });
    set = saved.utme?.todaySet?.date === date ? saved.utme.todaySet : fresh;
  }

  const answeredToday = new Set(Object.values(access.profile.answeredQuestionIds).flat());
  const doneIds = set.questionIds.slice(0, state.planDays[date]?.done ?? 0).filter((id) => answeredToday.has(id));
  const { questions, passages } = publicQuestions(set.questionIds);
  return { ok: true, today: { date, questions, passages, reviewCount: set.reviewCount, doneIds, focus: set.focus } };
}

export type PracticeFeedback = ExamPracticeFeedback;

/** Grades one practice answer. Only questions in today's set count toward the plan. */
export async function answerPractice(questionId: string, optionId: string, confidence?: number): Promise<{ ok: true; feedback: PracticeFeedback } | { ok: false; message: string }> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const question = getQuestionById(questionId);
  if (!question || question.type !== "mcq" || !question.correctOptionId) return { ok: false, message: "Question not found." };
  if (!/^[a-h]$/.test(optionId)) return { ok: false, message: "Invalid answer." };
  const conf = parseConfidence(confidence);
  if (!conf.ok) return { ok: false, message: "Confidence must be 1, 2 or 3." };

  const date = todayIso();
  const grade = gradeAnswer(question, { optionId });
  const trail: EvidenceEvent[] = [];
  await updateProfile((current) => {
    const profile = applyGradedAnswer(current, question, grade.correct, "p", date, { opt: optionId, conf: conf.value, into: trail });
    const utme = profile.utme;
    if (!utme || utme.todaySet?.date !== date || !utme.todaySet.questionIds.includes(questionId)) return profile;
    const day = utme.planDays[date] ?? { assigned: utme.todaySet.questionIds.length, done: 0 };
    return { ...profile, utme: { ...utme, planDays: { ...utme.planDays, [date]: { ...day, done: Math.min(day.assigned, day.done + 1) } } } };
  });
  await logEvidence(access.profileId, trail);
  await recordMisconceptions(access.profileId, trail);

  return {
    ok: true,
    feedback: examPracticeFeedback(question, question.correctOptionId, optionId, grade, conf.value),
  };
}
