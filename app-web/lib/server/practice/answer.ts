import type { Question } from "@/lib/content/schema";
import { applyEvidence, getRecord, type MasteryUpdate } from "@/lib/domain/mastery/mastery";
import { recordInNotebook, type MistakeOutcome } from "@/lib/domain/mistakes/notebook";
import { localDate, recordActivity } from "@/lib/domain/student/activity";
import { recordAnswered } from "@/lib/domain/student/coverage";
import type { StudentProfile } from "@/lib/domain/student/types";

/**
 * What one graded answer, or one opened lesson, does to a student's profile. Answers given online (submitAnswer) and
 * answers brought in from a device that was offline (lib/server/offline) both come through here, so the two can never
 * count differently. Pure: call it inside `updateProfile`.
 *
 * `at` is when it happened. Online that is now; offline it can be days ago, after newer work on another device, so
 * nothing dated here ever moves backwards.
 */
export interface AnswerFacts {
  correct: boolean;
  at: Date;
  attempts?: number;
  hintsUsed?: number;
  confidence?: 1 | 2 | 3;
}

export interface AppliedAnswer {
  profile: StudentProfile;
  update: MasteryUpdate;
  outcome: MistakeOutcome;
}

/** The later of two ISO times or dates; the second when there is no first. */
const later = (known: string | null | undefined, next: string): string => (known && known > next ? known : next);

export function applyAnswer(profile: StudentProfile, question: Pick<Question, "id" | "subtopicId" | "difficulty">, facts: AnswerFacts): AppliedAnswer {
  const { at, correct, confidence } = facts;
  const before = getRecord(profile.mastery, question.subtopicId);
  const update = applyEvidence(
    before,
    { subtopicId: question.subtopicId, correct, difficulty: question.difficulty, attempts: facts.attempts ?? 1, hintsUsed: facts.hintsUsed ?? 0, confidence },
    at,
  );
  const record = { ...update.record, lastPractisedAt: later(before.lastPractisedAt, at.toISOString()) };
  const day = localDate(at);
  const { notebook, outcome } = inNotebook(profile, question.id, correct, day, confidence);
  return {
    update: { ...update, record },
    outcome,
    profile: {
      ...profile,
      mistakes: notebook,
      xp: profile.xp + update.xpAwarded,
      mastery: { ...profile.mastery, [question.subtopicId]: record },
      answeredQuestionIds: recordAnswered(profile.answeredQuestionIds, question.subtopicId, question.id),
      activity: recordActivity(profile.activity, day, { answered: { correct } }),
      lastActiveDate: later(profile.lastActiveDate, at.toISOString().slice(0, 10)),
    },
  };
}

/**
 * The notebook works in days going forwards. An answer from before the question's last entry cannot take the place of
 * it: an earlier right answer proves nothing about a later miss, and an earlier miss does not undo a later right answer.
 */
function inNotebook(profile: StudentProfile, questionId: string, correct: boolean, day: string, confidence: 1 | 2 | 3 | undefined): ReturnType<typeof recordInNotebook> {
  const known = profile.mistakes?.items.find((item) => item.questionId === questionId);
  if (!profile.mistakes || !known || later(known.lastRightOn, known.addedOn) <= day) return recordInNotebook(profile.mistakes, questionId, correct, day, confidence);
  if (correct) return { notebook: profile.mistakes, outcome: "unchanged" };
  const items = profile.mistakes.items.map((item) => (item === known ? { ...item, misses: item.misses + 1, addedOn: item.addedOn < day ? item.addedOn : day } : item));
  return { notebook: { ...profile.mistakes, items }, outcome: "missed-again" };
}

export function applyLessonVisit(profile: StudentProfile, subjectId: string, subtopicId: string, at: Date): StudentProfile {
  const iso = at.toISOString();
  const last = profile.lastVisited[subjectId];
  const lastAt = last ? profile.visitedSubtopicIds[last] : undefined;
  return {
    ...profile,
    lastVisited: lastAt && lastAt > iso ? profile.lastVisited : { ...profile.lastVisited, [subjectId]: subtopicId },
    visitedSubtopicIds: { ...profile.visitedSubtopicIds, [subtopicId]: later(profile.visitedSubtopicIds[subtopicId], iso) },
    lastStudiedAt: { ...profile.lastStudiedAt, [subjectId]: later(profile.lastStudiedAt[subjectId], iso) },
    activity: recordActivity(profile.activity, localDate(at), { lesson: true }),
    lastActiveDate: later(profile.lastActiveDate, iso.slice(0, 10)),
  };
}
