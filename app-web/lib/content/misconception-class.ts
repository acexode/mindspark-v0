import { SCHOOL_ORDER, taughtByClass } from "@/lib/domain/knowledge-graph/graph";
import { classLevelsForSubtopic, isClassVisible, isYearGated } from "./class-visibility";
import { getSubtopic } from "./loader";
import type { Misconception } from "./misconception-schema";

/**
 * A mistake such as "the sign is not changed when a term moves" is made in JSS2 and in SS2, so one catalogue entry
 * lists junior and senior subtopics together. These helpers fit an entry to one student: their own part of school
 * first, earlier work only to fill a gap, and never work their class has not been taught.
 */

/** Two questions raise a suspicion and three check it: with fewer than this in the student's own part of school, earlier work fills in. */
export const ENOUGH_QUESTIONS = 5;

const subtopicOf = (lessonId: string) => lessonId.replace(/\.lesson$/, "");

/** In the student's own library: their class or an earlier one in the same part of school. */
function isOwn(subtopicId: string, studentClass: string): boolean {
  const found = getSubtopic(subtopicId);
  if (!found) return false;
  if (!isYearGated(found.subject)) return true;
  return isClassVisible(studentClass, found.topic.classLevels) && isClassVisible(studentClass, classLevelsForSubtopic(found.topic, found.subtopic));
}

/** Taught by now, counting JSS as earlier than SS. */
export function isTaught(subtopicId: string, studentClass: string): boolean {
  const found = getSubtopic(subtopicId);
  if (!found) return false;
  return taughtByClass(
    { yearGated: isYearGated(found.subject), topicClassLevels: found.topic.classLevels, classLevels: classLevelsForSubtopic(found.topic, found.subtopic) },
    studentClass,
  );
}

/**
 * The entry as this student should meet it. `questionCount` says how many questions about the mistake a set of
 * subtopics has. An entry with nothing the class has been taught comes back unchanged.
 */
export function fitToClass(misconception: Misconception, studentClass: string, questionCount: (subtopicIds: string[]) => number): Misconception {
  const own = misconception.subtopicIds.filter((id) => isOwn(id, studentClass));
  const earlier = misconception.subtopicIds.filter((id) => !own.includes(id) && isTaught(id, studentClass));
  const subtopicIds = questionCount(own) >= ENOUGH_QUESTIONS ? own : [...own, ...earlier];
  if (subtopicIds.length === 0) return misconception;

  const chosen = misconception.remedy.lessonIds;
  // The catalogue's lessons were mostly chosen for seniors; a junior gets the lessons where the mistake comes up for them.
  const lessons = [
    chosen.filter((id) => isOwn(subtopicOf(id), studentClass)),
    own.map((id) => `${id}.lesson`),
    chosen.filter((id) => isTaught(subtopicOf(id), studentClass)),
    subtopicIds.map((id) => `${id}.lesson`),
  ].find((list) => list.length > 0)!;
  return { ...misconception, subtopicIds, remedy: { ...misconception.remedy, lessonIds: lessons } };
}

/**
 * Remedy lessons for someone working in `subtopicId`, when only the work is known: none from later in school than
 * that work. With nothing left, the subtopic's own lesson.
 */
export function lessonsUpTo(misconception: Misconception, subtopicId: string): string[] {
  const found = getSubtopic(subtopicId);
  const all = misconception.remedy.lessonIds;
  if (!found || !isYearGated(found.subject)) return all;
  const level = Math.max(...classLevelsForSubtopic(found.topic, found.subtopic).map((l) => SCHOOL_ORDER.indexOf(l)));
  if (level < 0) return all;
  const fitting = all.filter((id) => isTaught(subtopicOf(id), SCHOOL_ORDER[level]!));
  return fitting.length > 0 ? fitting : [`${subtopicId}.lesson`];
}
