import "server-only";
import type { Question } from "@/lib/content/schema";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { addAttempt, theoryScore } from "@/lib/domain/ssce/theory";
import type { SsceState, TheoryAttempt } from "@/lib/domain/ssce/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { recordEvidence } from "@/lib/domain/utme/evidence";
import type { EvidenceSource } from "@/lib/domain/utme/types";
import { applyCourseEvidence, type AnswerTrail } from "@/lib/server/exams/record";
import { lineForQuestion } from "./bank";

export function freshSsceState(now = new Date()): SsceState {
  return { startedAt: now.toISOString(), lineStats: {}, mocks: [], theory: [] };
}

/** The profile's SSCE block, created on first use: there is no setup step. */
export function ssceStateOf(profile: StudentProfile): SsceState {
  return profile.ssce ?? freshSsceState();
}

/**
 * One graded objective answer: course mastery (through the same path UTME uses) plus the SSCE line record.
 * Its evidence event goes into `trail.into`; the caller logs it after writing. Returns a new profile; the caller writes it once.
 */
export function applySsceAnswer(
  profile: StudentProfile,
  question: Question,
  correct: boolean,
  source: EvidenceSource,
  today: string,
  trail: Omit<AnswerTrail, "src">,
): StudentProfile {
  const ssce = ssceStateOf(profile);
  const lineId = lineForQuestion(question.id);
  return {
    ...applyCourseEvidence(profile, question, correct, today, { ...trail, src: "ssce" }),
    ssce: { ...ssce, lineStats: lineId ? recordEvidence(ssce.lineStats, lineId, correct, today, source) : ssce.lineStats },
  };
}

/** A marked theory answer: stored, and counted for mastery as correct once it earns 60% of its points. */
export function applyTheoryAttempt(profile: StudentProfile, question: Question, attempt: TheoryAttempt, today: string, into: EvidenceEvent[]): StudentProfile {
  const ssce = ssceStateOf(profile);
  return {
    ...applyCourseEvidence(profile, question, theoryScore(attempt).passed, today, { src: "ssce", into }),
    ssce: { ...ssce, theory: addAttempt(ssce.theory, attempt) },
  };
}
