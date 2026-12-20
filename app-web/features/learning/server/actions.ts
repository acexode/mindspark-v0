"use server";

import { revalidatePath } from "next/cache";
import { getContentIndex, getQuestionById, getSubject } from "@/lib/content/loader";
import { requestGenerationIfNeeded } from "@/lib/content/generation-requests";
import { filterSubjectForClass } from "@/lib/content/class-visibility";
import { gradeAnswer, type SubmittedAnswer } from "@/lib/domain/assessment/grading";
import { applyEvidence, getRecord } from "@/lib/domain/mastery/mastery";
import { describeOutcome, recordInNotebook, type MistakeOutcome } from "@/lib/domain/mistakes/notebook";
import { TOPIC_PRACTICE_UNLOCK_PERCENT } from "@/lib/domain/mastery/progression";
import type { StudentProfile } from "@/lib/domain/student/types";
import { recordAnswered } from "@/lib/domain/student/coverage";
import { localDate, recordActivity } from "@/lib/domain/student/activity";
import { answerEvent } from "@/lib/domain/evidence/log";
import { confidenceFeedback, parseConfidence } from "@/lib/domain/confidence/confidence";
import { logEvidence } from "@/lib/server/evidence/store";
import { currentSessionId, readProfileOrDefault, resetProfile, updateProfile, writeProfile } from "@/lib/server/profile/store";

export interface OnboardingInput {
  preferredName: string;
  ageBand: StudentProfile["ageBand"];
  educationLevel: StudentProfile["educationLevel"];
  classLevel: string;
  institution?: string;
  programme?: string;
  programmeId?: string;
  currentSemester?: 1 | 2;
  examTargets: StudentProfile["examTargets"];
  selectedSubjectIds: string[];
  goal: StudentProfile["goal"];
}

/**
 * Keeps only enrolments the student can actually study.
 *
 * Secondary follows the JSS/SS band: a subject with nothing visible at their
 * class is dropped. Undergraduates browse an open catalogue and may legitimately
 * enrol in a course from another year — a retake, an elective, or simply working
 * ahead — so year is not a filter for them. Applying the band rule here silently
 * deleted such enrolments and made onboarding fail with "Please complete the
 * required fields".
 */
function enrollableSubjectIds(
  subjectIds: string[],
  classLevel: string,
  educationLevel: StudentProfile["educationLevel"],
): string[] {
  return subjectIds.filter((id) => {
    const subject = getSubject(id);
    if (!subject) return false;
    if (educationLevel === "undergraduate") return subject.level === "undergraduate";
    return filterSubjectForClass(subject, classLevel).topics.length > 0;
  });
}

function normalizeProfileInput(input: OnboardingInput) {
  const preferredName = input.preferredName.trim();
  const isUndergraduate = input.educationLevel === "undergraduate";
  const selectedSubjectIds = enrollableSubjectIds(
    input.selectedSubjectIds,
    input.classLevel,
    input.educationLevel,
  );

  return {
    preferredName,
    ageBand: input.ageBand,
    educationLevel: input.educationLevel,
    classLevel: input.classLevel,
    institution: isUndergraduate ? input.institution?.trim() || undefined : undefined,
    programme: isUndergraduate ? input.programme?.trim() || undefined : undefined,
    programmeId: isUndergraduate ? input.programmeId : undefined,
    currentSemester: isUndergraduate ? input.currentSemester : undefined,
    examTargets: isUndergraduate
      ? (["none"] as StudentProfile["examTargets"])
      : input.examTargets.length > 0
        ? input.examTargets
        : (["none"] as StudentProfile["examTargets"]),
    selectedSubjectIds,
    goal: input.goal,
  };
}

/** Never generates in-request: only queues a durable request the operator drains offline. */
function requestGenerationForCourses(subjectIds: string[]): void {
  const index = getContentIndex();
  for (const id of subjectIds) requestGenerationIfNeeded(index, id);
}

function revalidateStudentPaths() {
  revalidatePath("/home");
  revalidatePath("/library");
  revalidatePath("/practice");
  revalidatePath("/quiz");
  revalidatePath("/progress");
  revalidatePath("/profile");
}

export async function saveOnboarding(input: OnboardingInput): Promise<{ ok: boolean }> {
  if (!input.preferredName.trim()) return { ok: false };

  const next = normalizeProfileInput(input);
  if (next.selectedSubjectIds.length === 0) return { ok: false };

  await updateProfile((current) => ({
    ...current,
    ...next,
    onboarded: true,
    lastActiveDate: new Date().toISOString().slice(0, 10),
  }));

  requestGenerationForCourses(next.selectedSubjectIds);
  revalidateStudentPaths();
  return { ok: true };
}

export async function updateStudentProfile(input: OnboardingInput): Promise<{ ok: boolean }> {
  if (!input.preferredName.trim()) return { ok: false };

  const next = normalizeProfileInput(input);
  if (next.selectedSubjectIds.length === 0) return { ok: false };

  await updateProfile((current) => ({
    ...current,
    ...next,
    lastActiveDate: new Date().toISOString().slice(0, 10),
  }));

  requestGenerationForCourses(next.selectedSubjectIds);
  revalidateStudentPaths();
  return { ok: true };
}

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
}

/** Where a single answer was given. Only a label for the evidence log: it changes nothing about grading. */
export type AnswerSurface = "lesson" | "practice" | "notebook";
const SURFACES: readonly AnswerSurface[] = ["lesson", "practice", "notebook"];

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
  const profile = await readProfileOrDefault();
  const currentRecord = getRecord(profile.mastery, question.subtopicId);

  if (grade.requiresManualReview) {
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
    };
  }

  const update = applyEvidence(currentRecord, {
    subtopicId: question.subtopicId,
    correct: grade.correct,
    difficulty: question.difficulty,
    attempts: context.attempts ?? 1,
    hintsUsed: context.hintsUsed ?? 0,
    confidence: confidence.value,
  });

  const today = localDate();
  const notebook = recordInNotebook(profile.mistakes, question.id, grade.correct, today, confidence.value);

  await writeProfile({
    ...profile,
    mistakes: notebook.notebook,
    xp: profile.xp + update.xpAwarded,
    mastery: { ...profile.mastery, [question.subtopicId]: update.record },
    answeredQuestionIds: recordAnswered(profile.answeredQuestionIds, question.subtopicId, question.id),
    activity: recordActivity(profile.activity, today, { answered: { correct: grade.correct } }),
    lastActiveDate: new Date().toISOString().slice(0, 10),
  });
  await logEvidence(await currentSessionId(), [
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
  ]);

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
  };
}

export async function recordLessonVisit(subjectId: string, subtopicId: string): Promise<void> {
  await updateProfile((current) => ({
    ...current,
    lastVisited: { ...current.lastVisited, [subjectId]: subtopicId },
    visitedSubtopicIds: { ...current.visitedSubtopicIds, [subtopicId]: new Date().toISOString() },
    lastStudiedAt: { ...current.lastStudiedAt, [subjectId]: new Date().toISOString() },
    activity: recordActivity(current.activity, localDate(), { lesson: true }),
    lastActiveDate: new Date().toISOString().slice(0, 10),
  }));
  await logEvidence(await currentSessionId(), [{ k: "lesson", at: new Date().toISOString(), sub: subtopicId }]);
}

export interface TopicPracticeRecordResult {
  best: number;
  passed: boolean;
  justUnlocked: boolean;
}

/** Records a finished topic-practice session. Best score wins; 50% unlocks the next topic. */
export async function recordTopicPracticeScore(
  topicId: string,
  accuracyPercent: number,
): Promise<TopicPracticeRecordResult> {
  const clamped = Math.max(0, Math.min(100, Math.round(accuracyPercent)));
  let previous = 0;

  await updateProfile((current) => {
    previous = current.topicPracticeBest[topicId] ?? 0;
    if (clamped <= previous) return current;
    return {
      ...current,
      topicPracticeBest: { ...current.topicPracticeBest, [topicId]: clamped },
    };
  });

  const best = Math.max(previous, clamped);
    const passed = best >= TOPIC_PRACTICE_UNLOCK_PERCENT;
    revalidateStudentPaths();
    return { best, passed, justUnlocked: previous < TOPIC_PRACTICE_UNLOCK_PERCENT && passed };
}

export async function addSubject(subjectId: string): Promise<void> {
  await updateProfile((current) =>
    current.selectedSubjectIds.includes(subjectId)
      ? current
      : { ...current, selectedSubjectIds: [...current.selectedSubjectIds, subjectId] },
  );
  requestGenerationForCourses([subjectId]);
  revalidatePath("/library");
}

export async function getProfile(): Promise<StudentProfile> {
  return readProfileOrDefault();
}

export async function clearProfile(): Promise<void> {
  await resetProfile();
  revalidatePath("/", "layout");
}
