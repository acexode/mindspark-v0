"use server";

import { getQuestionById } from "@/lib/content/loader";
import { getUtmeContent } from "@/lib/content/utme";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import { utmeAccess } from "@/lib/server/utme/access";
import type { PracticeFeedback } from "./practice-actions";

/**
 * Grades one set-novel practice answer. Nothing is recorded: until the pack has been checked against
 * the book its questions must not move mastery or the predicted score.
 */
export async function checkNovelAnswer(questionId: string, optionId: string): Promise<{ ok: true; feedback: PracticeFeedback } | { ok: false; message: string }> {
  const access = await utmeAccess();
  if (!access.ok) return { ok: false, message: access.message };
  const novel = getUtmeContent().novel;
  const question = getQuestionById(questionId);
  if (!novel || !question || question.subtopicId !== novel.questionSubtopicId || question.type !== "mcq" || !question.correctOptionId) {
    return { ok: false, message: "Question not found." };
  }
  if (!/^[a-h]$/.test(optionId)) return { ok: false, message: "Invalid answer." };

  const grade = gradeAnswer(question, { optionId });
  return {
    ok: true,
    feedback: { correct: grade.correct, correctOptionId: question.correctOptionId, explanation: grade.explanation, distractorNote: grade.distractorNote },
  };
}
