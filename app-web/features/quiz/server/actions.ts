"use server";

import { getQuestionById } from "@/lib/content/loader";
import { gradeAnswer, type SubmittedAnswer } from "@/lib/domain/assessment/grading";
import { applyEvidence, getRecord } from "@/lib/domain/mastery/mastery";
import { recordInNotebook } from "@/lib/domain/mistakes/notebook";
import { localDate } from "@/lib/domain/student/activity";
import { answerEvent } from "@/lib/domain/evidence/log";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { currentSessionId, readProfileOrDefault, writeProfile } from "@/lib/server/profile/store";

export interface QuizReviewItem {
  questionId: string;
  stem: string;
  correct: boolean;
  /** Theory/matching/ordering answers cannot be auto-graded; excluded from scoring. */
  pendingReview: boolean;
  yourAnswerLabel: string;
  correctAnswerLabel: string;
  explanation: string;
}

export interface QuizSubmission {
  questionId: string;
  answer: SubmittedAnswer;
}

/**
 * Grades a whole paper at once. Mastery is applied per question so a quiz
 * contributes the same kind of evidence as practice, at a lower weight since
 * no hints were available.
 */
export async function submitQuiz(submissions: QuizSubmission[]): Promise<{ items: QuizReviewItem[] }> {
  const profile = await readProfileOrDefault();
  const mastery = { ...profile.mastery };
  const items: QuizReviewItem[] = [];
  const today = localDate();
  let mistakes = profile.mistakes;
  let xpEarned = 0;
  const events: EvidenceEvent[] = [];

  for (const submission of submissions) {
    const question = getQuestionById(submission.questionId);
    if (!question) continue;

    const answered = Boolean(submission.answer.optionId || submission.answer.value);
    const grade = gradeAnswer(question, submission.answer);
    const pendingReview = grade.requiresManualReview;
    const correct = !pendingReview && answered && grade.correct;

    if (!pendingReview) {
      const update = applyEvidence(getRecord(mastery, question.subtopicId), {
        subtopicId: question.subtopicId,
        correct,
        difficulty: question.difficulty,
        attempts: 1,
        hintsUsed: 0,
      });

      mastery[question.subtopicId] = update.record;
      xpEarned += update.xpAwarded;
      // A question left blank is not a mistake to re-ask; one answered wrong is.
      if (answered) mistakes = recordInNotebook(mistakes, question.id, correct, today).notebook;
      events.push(answerEvent({ questionId: question.id, subtopicId: question.subtopicId, correct, src: "quiz", optionId: submission.answer.optionId }));
    }

    items.push({
      questionId: question.id,
      stem: question.stem,
      correct,
      pendingReview,
      yourAnswerLabel: labelFor(question, submission.answer),
      correctAnswerLabel: grade.correctAnswerLabel,
      explanation: grade.explanation,
    });
  }

  await writeProfile({
    ...profile,
    xp: profile.xp + xpEarned,
    mastery,
    mistakes,
    lastActiveDate: new Date().toISOString().slice(0, 10),
  });
  await logEvidence(await currentSessionId(), events);

  return { items };
}

function labelFor(
  question: NonNullable<ReturnType<typeof getQuestionById>>,
  answer: SubmittedAnswer,
): string {
  if (answer.optionId) {
    return question.options?.find((o) => o.id === answer.optionId)?.text ?? answer.optionId;
  }
  return answer.value !== undefined ? String(answer.value) : "";
}
