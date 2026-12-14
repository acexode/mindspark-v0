import type { Question } from "@/lib/content/schema";
import { applyEvidence, getRecord } from "@/lib/domain/mastery/mastery";
import { recordInNotebook } from "@/lib/domain/mistakes/notebook";
import { recordActivity } from "@/lib/domain/student/activity";
import { recordAnswered } from "@/lib/domain/student/coverage";
import type { StudentProfile } from "@/lib/domain/student/types";

/**
 * The course-side effect of one graded exam-prep answer (UTME or SSCE): subtopic mastery and XP, so the
 * work shows in Progress, plus coverage and the activity log. Returns a new profile; the caller adds its
 * own exam state and writes once.
 */
export function applyCourseEvidence(profile: StudentProfile, question: Question, correct: boolean, today: string, answered = true): StudentProfile {
  const mastery = applyEvidence(getRecord(profile.mastery, question.subtopicId), {
    subtopicId: question.subtopicId,
    correct,
    difficulty: question.difficulty,
    attempts: 1,
    hintsUsed: 0,
  });
  return {
    ...profile,
    xp: profile.xp + mastery.xpAwarded,
    mastery: { ...profile.mastery, [question.subtopicId]: mastery.record },
    answeredQuestionIds: recordAnswered(profile.answeredQuestionIds, question.subtopicId, question.id),
    activity: recordActivity(profile.activity, today, { answered: { correct } }),
    lastActiveDate: today,
    mistakes: answered ? recordInNotebook(profile.mistakes, question.id, correct, today).notebook : profile.mistakes,
  };
}
