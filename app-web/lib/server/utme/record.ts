import "server-only";
import type { Question } from "@/lib/content/schema";
import type { StudentProfile } from "@/lib/domain/student/types";
import { recordEvidence, scheduleReview } from "@/lib/domain/utme/evidence";
import type { EvidenceSource } from "@/lib/domain/utme/types";
import { applyCourseEvidence, type AnswerTrail } from "@/lib/server/exams/record";
import { lineForQuestion } from "./bank";

/**
 * One graded UTME answer, applied everywhere it counts: course mastery (so UTME work shows in Progress),
 * the syllabus-line record that drives prediction, the mistake-review queue, coverage and the activity log.
 * A wrong answer also goes into the mistakes notebook; a mock question left blank does not (pass answered: false).
 * Its evidence event goes into `trail.into`; the caller logs it after writing. Returns a new profile; the caller writes it once.
 */
export function applyGradedAnswer(
  profile: StudentProfile,
  question: Question,
  correct: boolean,
  source: EvidenceSource,
  today: string,
  trail: Omit<AnswerTrail, "src">,
  answered = true,
): StudentProfile {
  const utme = profile.utme;
  if (!utme) return profile;
  const lineId = lineForQuestion(question.id);
  const next = applyCourseEvidence(profile, question, correct, today, { ...trail, src: "utme" }, answered);
  return {
    ...next,
    utme: {
      ...utme,
      lineStats: lineId ? recordEvidence(utme.lineStats, lineId, correct, today, source) : utme.lineStats,
      reviewQueue: scheduleReview(utme.reviewQueue, question.id, correct, today),
    },
  };
}
