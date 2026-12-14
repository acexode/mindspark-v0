import "server-only";
import type { Question } from "@/lib/content/schema";
import { addAttempt, theoryScore } from "@/lib/domain/ssce/theory";
import type { SsceState, TheoryAttempt } from "@/lib/domain/ssce/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { recordEvidence } from "@/lib/domain/utme/evidence";
import type { EvidenceSource } from "@/lib/domain/utme/types";
import { applyCourseEvidence } from "@/lib/server/exams/record";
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
 * Returns a new profile; the caller writes it once.
 */
export function applySsceAnswer(profile: StudentProfile, question: Question, correct: boolean, source: EvidenceSource, today: string): StudentProfile {
  const ssce = ssceStateOf(profile);
  const lineId = lineForQuestion(question.id);
  return {
    ...applyCourseEvidence(profile, question, correct, today),
    ssce: { ...ssce, lineStats: lineId ? recordEvidence(ssce.lineStats, lineId, correct, today, source) : ssce.lineStats },
  };
}

/** A marked theory answer: stored, and counted for mastery as correct once it earns 60% of its points. */
export function applyTheoryAttempt(profile: StudentProfile, question: Question, attempt: TheoryAttempt, today: string): StudentProfile {
  const ssce = ssceStateOf(profile);
  return {
    ...applyCourseEvidence(profile, question, theoryScore(attempt).passed, today),
    ssce: { ...ssce, theory: addAttempt(ssce.theory, attempt) },
  };
}
