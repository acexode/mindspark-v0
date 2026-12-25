import type { Question } from "@/lib/content/schema";
import type { Confidence } from "@/lib/domain/confidence/confidence";
import { answerEvent } from "@/lib/domain/evidence/log";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { applyEvidence, getRecord } from "@/lib/domain/mastery/mastery";
import { recordInNotebook } from "@/lib/domain/mistakes/notebook";
import { recordActivity } from "@/lib/domain/student/activity";
import { recordAnswered } from "@/lib/domain/student/coverage";
import type { StudentProfile } from "@/lib/domain/student/types";

/**
 * Where a graded exam-prep answer leaves its evidence event. The caller collects the events in `into` and logs
 * them (`logEvidence`) after the profile is written, so this stays free of I/O and an event is never written for
 * an answer whose profile write failed.
 */
export interface AnswerTrail {
  /**
   * "lab": a finished virtual practical, once per linked subtopic (the "question" is the experiment).
   * "challenge": a finished real-world challenge, once per concept it uses (the "question" is the challenge).
   * "construction": a finished ruler-and-compasses task, once ever (the "question" is the task).
   * "arena": a duel or weekly-set answer (once per question).
   * "igcse": a written IGCSE question, once it is marked (60% of its marks counts as right).
   * "class-test": an answer in a teacher's class test, counted once the test has closed.
   */
  src: "utme" | "ssce" | "lab" | "challenge" | "arena" | "construction" | "class-test" | "igcse";
  /** The chosen option id; absent for a blank or a written (theory) answer. */
  opt?: string;
  /**
   * How sure the student said they were, in untimed practice only (never a timed mock). It weighs the answer the
   * same way it does in course practice: a right guess counts for half, a confident miss brings the subtopic back.
   */
  conf?: Confidence;
  /** When it was answered, if not now (a class test is counted after it closes). */
  at?: Date;
  into: EvidenceEvent[];
}

/**
 * The course-side effect of one graded exam-prep answer (UTME or SSCE) or a finished lab: subtopic mastery and XP,
 * so the work shows in Progress, plus coverage, the activity log and exactly one evidence event. Returns a new
 * profile; the caller adds its own state and writes once. A lab or a written paper question is not in the
 * question bank, so it adds nothing to question coverage or the mistakes notebook.
 */
export function applyCourseEvidence(
  profile: StudentProfile,
  question: Pick<Question, "id" | "subtopicId" | "difficulty">,
  correct: boolean,
  today: string,
  trail: AnswerTrail,
  answered = true,
): StudentProfile {
  const mastery = applyEvidence(getRecord(profile.mastery, question.subtopicId), {
    subtopicId: question.subtopicId,
    correct,
    difficulty: question.difficulty,
    attempts: 1,
    hintsUsed: 0,
    confidence: trail.conf,
  });
  trail.into.push(answerEvent({ questionId: question.id, subtopicId: question.subtopicId, correct, src: trail.src, optionId: trail.opt, conf: trail.conf, at: trail.at }));
  const bankQuestion = !["lab", "challenge", "construction", "igcse"].includes(trail.src);
  return {
    ...profile,
    xp: profile.xp + mastery.xpAwarded,
    mastery: { ...profile.mastery, [question.subtopicId]: mastery.record },
    answeredQuestionIds: bankQuestion ? recordAnswered(profile.answeredQuestionIds, question.subtopicId, question.id) : profile.answeredQuestionIds,
    activity: recordActivity(profile.activity, today, { answered: { correct } }),
    lastActiveDate: today,
    mistakes: answered && bankQuestion ? recordInNotebook(profile.mistakes, question.id, correct, today, trail.conf).notebook : profile.mistakes,
  };
}
