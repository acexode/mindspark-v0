import { getMisconception, getSubtopic } from "./loader";
import { lessonsUpTo } from "./misconception-class";
import { learnHref } from "./navigation";
import type { Question } from "./schema";

/** At most this many lessons are offered: more is a reading list, not a next step. */
const MAX_REMEDIES = 2;

/** The student-facing part of a misconception, sent only with a graded wrong answer. */
export interface MisconceptionNote {
  id: string;
  /** The mistake's short name. */
  name: string;
  /** One kind, second-person sentence, written for the student. */
  explanation: string;
  /** Lessons that put it right, the question's own subtopic first. */
  remedies: Array<{ title: string; href: string }>;
}

/**
 * The misconception behind a wrong option, if the question maps that option to one. Server only: it reads the
 * answer-key field `optionMisconceptions`, so call it after grading and never for a right or unanswered question.
 * The teacher-facing `description` and the probe questions stay on the server.
 */
export function misconceptionNote(question: Question, optionId: string | undefined, correct: boolean): MisconceptionNote | null {
  if (correct || !optionId) return null;
  const id = question.optionMisconceptions?.[optionId];
  return id ? misconceptionNoteFor(id, question.subtopicId) : null;
}

/**
 * The student-facing note for a misconception id, with lessons that put it right (`ownSubtopicId`'s lesson
 * first when the remedy includes it). Used directly by worked-example predictions, which are not bank questions.
 * Never a lesson from later in school than the work itself. `skipOwn` leaves out the lesson the student is already in.
 */
export function misconceptionNoteFor(id: string, ownSubtopicId: string, options: { skipOwn?: boolean } = {}): MisconceptionNote | null {
  const misconception = getMisconception(id);
  if (!misconception) return null;

  const own = `${ownSubtopicId}.lesson`;
  const lessonIds = [...lessonsUpTo(misconception, ownSubtopicId)]
    .filter((lessonId) => !(options.skipOwn && lessonId === own))
    .sort((a, b) => Number(b === own) - Number(a === own));
  const remedies: MisconceptionNote["remedies"] = [];
  for (const lessonId of lessonIds) {
    const found = getSubtopic(lessonId.replace(/\.lesson$/, ""));
    if (!found) continue;
    remedies.push({ title: found.subtopic.name, href: learnHref(found.subject, found.topic, found.subtopic) });
    if (remedies.length === MAX_REMEDIES) break;
  }
  return { id: misconception.id, name: misconception.name, explanation: misconception.studentWording, remedies };
}
