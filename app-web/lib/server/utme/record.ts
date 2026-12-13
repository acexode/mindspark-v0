import "server-only";
import type { Question } from "@/lib/content/schema";
import { applyEvidence, getRecord } from "@/lib/domain/mastery/mastery";
import { recordActivity } from "@/lib/domain/student/activity";
import { recordAnswered } from "@/lib/domain/student/coverage";
import type { StudentProfile } from "@/lib/domain/student/types";
import { recordInNotebook } from "@/lib/domain/mistakes/notebook";
import { recordEvidence, scheduleReview } from "@/lib/domain/utme/evidence";
import type { EvidenceSource } from "@/lib/domain/utme/types";
import { lineForQuestion } from "./bank";

/**
 * One graded UTME answer, applied everywhere it counts: course mastery (so UTME work shows in Progress),
 * the syllabus-line record that drives prediction, the mistake-review queue, coverage and the activity log.
 * A wrong answer also goes into the mistakes notebook; a mock question left blank does not (pass answered: false).
 * Returns a new profile; the caller writes it once.
 */
export function applyGradedAnswer(
  profile: StudentProfile,
  question: Question,
  correct: boolean,
  source: EvidenceSource,
  today: string,
  answered = true,
): StudentProfile {
  const utme = profile.utme;
  if (!utme) return profile;
  const lineId = lineForQuestion(question.id);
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
    utme: {
      ...utme,
      lineStats: lineId ? recordEvidence(utme.lineStats, lineId, correct, today, source) : utme.lineStats,
      reviewQueue: scheduleReview(utme.reviewQueue, question.id, correct, today),
    },
  };
}
