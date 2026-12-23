"use server";

import { getQuestionById } from "@/lib/content/loader";
import { constructionFor } from "@/lib/content/constructions";
import { experimentFor } from "@/lib/content/labs";
import { misconceptionNote, type MisconceptionNote } from "@/lib/content/misconception-note";
import { gradeAnswer, type SubmittedAnswer } from "@/lib/domain/assessment/grading";
import { applyEvidence, getRecord } from "@/lib/domain/mastery/mastery";
import { recordInNotebook } from "@/lib/domain/mistakes/notebook";
import { localDate } from "@/lib/domain/student/activity";
import { answerEvent } from "@/lib/domain/evidence/log";
import { parseConfidence } from "@/lib/domain/confidence/confidence";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { logEvidence } from "@/lib/server/evidence/store";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentSessionId, updateProfile } from "@/lib/server/profile/store";

export interface QuizReviewItem {
  questionId: string;
  stem: string;
  correct: boolean;
  /** Theory/matching/ordering answers cannot be auto-graded; excluded from scoring. */
  pendingReview: boolean;
  yourAnswerLabel: string;
  correctAnswerLabel: string;
  explanation: string;
  /** The mistake behind the chosen wrong option, when the question maps it. Sent only with the graded paper. */
  misconception?: MisconceptionNote;
  /** A virtual practical about this question's experiment: "Try this experiment". */
  experiment?: { title: string; href: string };
  /** The Board's task for a question about a construction: "Construct it yourself". */
  construction?: { title: string; href: string };
}

export interface QuizSubmission {
  questionId: string;
  answer: SubmittedAnswer;
  /** How sure the student said they were, on the questions that asked: 1, 2 or 3. */
  confidence?: number;
}

/**
 * Grades a whole paper at once. Mastery is applied per question so a quiz
 * contributes the same kind of evidence as practice, at a lower weight since
 * no hints were available.
 */
export async function submitQuiz(submissions: QuizSubmission[]): Promise<{ items: QuizReviewItem[] } | { error: string }> {
  // Checked before anything is graded, so a bad value never leaves half a paper recorded.
  if (submissions.some((s) => !parseConfidence(s.confidence).ok)) return { error: "Confidence must be 1, 2 or 3" };
  let items: QuizReviewItem[] = [];
  let events: EvidenceEvent[] = [];
  // The paper is marked against the profile inside its lock, so an answer elsewhere at the same moment is not lost.
  await updateProfile((profile) => {
    const marked = markPaper(profile, submissions);
    items = marked.items;
    events = marked.events;
    return marked.profile;
  });
  const profileId = await currentSessionId();
  await logEvidence(profileId, events);
  await recordMisconceptions(profileId, events);

  return { items };
}

function markPaper(profile: StudentProfile, submissions: QuizSubmission[]): { profile: StudentProfile; items: QuizReviewItem[]; events: EvidenceEvent[] } {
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
    // A rating on a blank answer means nothing, so it is dropped.
    const parsed = parseConfidence(submission.confidence);
    const confidence = answered && parsed.ok ? parsed.value : undefined;

    if (!pendingReview) {
      const update = applyEvidence(getRecord(mastery, question.subtopicId), {
        subtopicId: question.subtopicId,
        correct,
        difficulty: question.difficulty,
        attempts: 1,
        hintsUsed: 0,
        confidence,
      });

      mastery[question.subtopicId] = update.record;
      xpEarned += update.xpAwarded;
      // A question left blank is not a mistake to re-ask; one answered wrong is.
      if (answered) mistakes = recordInNotebook(mistakes, question.id, correct, today, confidence).notebook;
      events.push(answerEvent({ questionId: question.id, subtopicId: question.subtopicId, correct, src: "quiz", optionId: submission.answer.optionId, conf: confidence }));
    }

    items.push({
      questionId: question.id,
      stem: question.stem,
      correct,
      pendingReview,
      yourAnswerLabel: labelFor(question, submission.answer),
      correctAnswerLabel: grade.correctAnswerLabel,
      explanation: grade.explanation,
      misconception: (!pendingReview && misconceptionNote(question, submission.answer.optionId, correct)) || undefined,
      experiment: experimentFor(question),
      construction: constructionFor(question),
    });
  }

  return {
    profile: { ...profile, xp: profile.xp + xpEarned, mastery, mistakes, lastActiveDate: new Date().toISOString().slice(0, 10) },
    items,
    events,
  };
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
