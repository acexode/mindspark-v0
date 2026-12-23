"use server";

import { getQuestionById } from "@/lib/content/loader";
import { constructionFor } from "@/lib/content/constructions";
import { experimentFor } from "@/lib/content/labs";
import { misconceptionNote, type MisconceptionNote } from "@/lib/content/misconception-note";
import { gradeAnswer, type SubmittedAnswer } from "@/lib/domain/assessment/grading";
import { applyEvidence, getRecord } from "@/lib/domain/mastery/mastery";
import { describeOutcome, recordInNotebook, type MistakeOutcome } from "@/lib/domain/mistakes/notebook";
import { recordAnswered } from "@/lib/domain/student/coverage";
import { localDate, recordActivity } from "@/lib/domain/student/activity";
import { answerEvent } from "@/lib/domain/evidence/log";
import { confidenceFeedback, parseConfidence } from "@/lib/domain/confidence/confidence";
import { logEvidence } from "@/lib/server/evidence/store";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { currentSessionId, readProfileOrDefault, updateProfile } from "@/lib/server/profile/store";

export interface AnswerResult {
  correct: boolean;
  /** Theory/matching/ordering answers cannot be auto-graded; mastery and XP are left untouched. */
  pendingReview: boolean;
  explanation: string;
  correctAnswerLabel: string;
  distractorNote?: string;
  masteryScore: number;
  masteryDelta: number;
  masteryState: string;
  xpAwarded: number;
  reason: string;
  /** What happened in the mistakes notebook, in plain words; absent when nothing changed. */
  notebookNote?: string;
  notebookOutcome?: MistakeOutcome;
  /** One short line when the student's rating changed what the answer means (a right guess, a confident miss). */
  confidenceNote?: { tone: "guess" | "surprise"; text: string };
  /** The mistake behind the chosen wrong option, when the question maps it. Only ever sent after grading. */
  misconception?: MisconceptionNote;
  /** A virtual practical about this question's experiment (exam-board questions only): "Try this experiment". */
  experiment?: { title: string; href: string };
  /** The Board's task, when the question is about a ruler-and-compasses construction: "Construct it yourself". */
  construction?: { title: string; href: string };
}

/** Where a single answer was given. Only a label for the evidence log: it changes nothing about grading. */
export type AnswerSurface = "lesson" | "practice" | "notebook" | "workspace" | "homework";
const SURFACES: readonly AnswerSurface[] = ["lesson", "practice", "notebook", "workspace", "homework"];

export interface AnswerContext {
  hintsUsed?: number;
  attempts?: number;
  surface?: AnswerSurface;
  /** Time on the question, measured in the browser; cleaned before it is stored. */
  ms?: number;
  /** How sure the student said they were: 1 guessing, 2 fairly sure, 3 very sure. Absent when not asked. */
  confidence?: number;
}

/**
 * The only place an answer is graded. The client never receives an answer key
 * before submitting, and never computes mastery or XP itself.
 */
export async function submitAnswer(
  questionId: string,
  answer: SubmittedAnswer,
  context: AnswerContext = {},
): Promise<AnswerResult | { error: string }> {
  const confidence = parseConfidence(context.confidence);
  if (!confidence.ok) return { error: "Confidence must be 1, 2 or 3" };
  const question = getQuestionById(questionId);
  if (!question) return { error: "Question not found" };

  const grade = gradeAnswer(question, answer);
  const experiment = experimentFor(question);
  const construction = constructionFor(question);

  if (grade.requiresManualReview) {
    const currentRecord = getRecord((await readProfileOrDefault()).mastery, question.subtopicId);
    return {
      correct: false,
      pendingReview: true,
      explanation: grade.explanation,
      correctAnswerLabel: grade.correctAnswerLabel,
      distractorNote: grade.distractorNote,
      masteryScore: currentRecord.score,
      masteryDelta: 0,
      masteryState: currentRecord.state,
      xpAwarded: 0,
      reason: "This question needs manual review — compare your answer with the explanation. Mastery is not affected.",
      experiment,
      construction,
    };
  }

  // Read, change and write the profile as one unit, so two answers arriving together both count.
  let update!: ReturnType<typeof applyEvidence>;
  let notebook!: ReturnType<typeof recordInNotebook>;
  await updateProfile((profile) => {
    update = applyEvidence(getRecord(profile.mastery, question.subtopicId), {
      subtopicId: question.subtopicId,
      correct: grade.correct,
      difficulty: question.difficulty,
      attempts: context.attempts ?? 1,
      hintsUsed: context.hintsUsed ?? 0,
      confidence: confidence.value,
    });
    const today = localDate();
    notebook = recordInNotebook(profile.mistakes, question.id, grade.correct, today, confidence.value);
    return {
      ...profile,
      mistakes: notebook.notebook,
      xp: profile.xp + update.xpAwarded,
      mastery: { ...profile.mastery, [question.subtopicId]: update.record },
      answeredQuestionIds: recordAnswered(profile.answeredQuestionIds, question.subtopicId, question.id),
      activity: recordActivity(profile.activity, today, { answered: { correct: grade.correct } }),
      lastActiveDate: new Date().toISOString().slice(0, 10),
    };
  });
  const profileId = await currentSessionId();
  const events = [
    answerEvent({
      questionId: question.id,
      subtopicId: question.subtopicId,
      correct: grade.correct,
      src: context.surface && SURFACES.includes(context.surface) ? context.surface : "practice",
      optionId: answer.optionId,
      ms: context.ms,
      hints: context.hintsUsed,
      tries: context.attempts,
      conf: confidence.value,
    }),
  ];
  await logEvidence(profileId, events);
  await recordMisconceptions(profileId, events);

  return {
    correct: grade.correct,
    pendingReview: false,
    explanation: grade.explanation,
    correctAnswerLabel: grade.correctAnswerLabel,
    distractorNote: grade.distractorNote,
    masteryScore: update.record.score,
    masteryDelta: update.delta,
    masteryState: update.record.state,
    xpAwarded: update.xpAwarded,
    reason: update.reason,
    notebookNote: describeOutcome(notebook.outcome) ?? undefined,
    notebookOutcome: notebook.outcome,
    confidenceNote: confidenceFeedback(grade.correct, confidence.value) ?? undefined,
    misconception: misconceptionNote(question, answer.optionId, grade.correct) ?? undefined,
    experiment,
    construction,
  };
}
