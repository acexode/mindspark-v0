import "server-only";
import { filterSubjectForClass } from "@/lib/content/class-visibility";
import { getContentIndex, getQuestionById, getSubject, getSubjects, type ContentIndex } from "@/lib/content/loader";
import type { Question, Subject } from "@/lib/content/schema";
import { MIN_QUESTIONS } from "@/lib/domain/classes/build";
import type { SourceQuestion } from "@/lib/domain/classes/paper";
import type { ClassRoom } from "@/lib/domain/classes/types";
import type { EducationLevel } from "@/lib/domain/student/types";
import { isArenaQuestion } from "@/lib/server/arena/bank";

/**
 * Which questions a class test may ask: the Arena's rule (reviewed four-option multiple choice that stands on its own,
 * with a figure only if the question carries it), from the parts of the subject this class level has reached.
 */
export interface TestSubject {
  /** Only the subtopics this class level sees. */
  subject: Subject;
  pool: Question[];
}

/** Working a pool out reads a whole subject's bank, so each is kept until the content is loaded again. */
const cache = new WeakMap<ContentIndex, Map<string, TestSubject | null>>();

/** One subject as this class may be tested on it, or null when the bank is too small for a test. */
export function testSubject(subjectId: string, classLevel: string): TestSubject | null {
  const index = getContentIndex();
  const kept = cache.get(index) ?? new Map<string, TestSubject | null>();
  cache.set(index, kept);
  const key = `${subjectId}|${classLevel}`;
  const known = kept.get(key);
  if (known !== undefined) return known;
  const made = build(subjectId, classLevel);
  kept.set(key, made);
  return made;
}

function build(subjectId: string, classLevel: string): TestSubject | null {
  const whole = getSubject(subjectId);
  if (!whole) return null;
  const subject = filterSubjectForClass(whole, classLevel);
  const pool = subject.topics.flatMap((t) => t.subtopics).flatMap((s) => (getContentIndex().questionsBySubtopicId.get(s.id) ?? []).filter(isArenaQuestion));
  return pool.length >= MIN_QUESTIONS ? { subject, pool } : null;
}

export interface SubjectChoice {
  id: string;
  name: string;
}

/** Subjects a class at this level can be set up with. */
export function subjectChoices(level: EducationLevel, classLevel: string): SubjectChoice[] {
  return getSubjects(level)
    .filter((s) => testSubject(s.id, classLevel))
    .map((s) => ({ id: s.id, name: s.name }))
    .sort((a, b) => (level === "undergraduate" ? a.name.localeCompare(b.name) : 0));
}

/** The class's subjects, still in the bank, in the order the teacher chose them. */
export function classSubjects(room: Pick<ClassRoom, "subjectIds" | "classLevel">): TestSubject[] {
  return room.subjectIds.flatMap((id) => testSubject(id, room.classLevel) ?? []);
}

/** Chosen questions in order. One since removed from the bank is left out everywhere, so nobody is marked on it. */
export function questionsFor(ids: readonly string[]): Question[] {
  return ids.flatMap((id) => getQuestionById(id) ?? []);
}

export function sourceOf(q: Question): SourceQuestion {
  return { id: q.id, options: q.options ?? [], explanation: q.explanation };
}

export function answerKey(ids: readonly string[]): Map<string, string> {
  return new Map(questionsFor(ids).flatMap((q) => (q.correctOptionId ? [[q.id, q.correctOptionId] as const] : [])));
}
