import "server-only";
import { getQuestionsForSubject, getSubject, getSubjects } from "@/lib/content/loader";
import { filterQuestionsByClass, filterSubjectForClass } from "@/lib/content/class-visibility";
import type { Question, Subject, Topic } from "@/lib/content/schema";
import { pointsAtOptions } from "@/lib/domain/assessment/option-order";
import { MIN_POOL } from "@/lib/domain/arena/match";
import { WEEKLY_SIZE } from "@/lib/domain/arena/week";
import type { StudentProfile } from "@/lib/domain/student/types";
import { standsAlone } from "@/lib/server/utme/bank";

/**
 * Which bank questions the Arena may ask: reviewed (published) four-option multiple choice that stands on its own
 * (no shared passage; a figure only if the question carries it). Each marks itself on the server, and nothing about
 * it needs a model.
 */
export function isArenaQuestion(q: Question): boolean {
  return (
    q.type === "mcq" &&
    q.options?.length === 4 &&
    Boolean(q.correctOptionId) &&
    q.provenance.reviewStatus === "published" &&
    !q.passageId &&
    // The Arena mixes the options, so none may point at the others ("All of the above").
    !pointsAtOptions(q.options.map((o) => o.text)) &&
    (Boolean(q.media) || standsAlone(q))
  );
}

export interface ArenaTopic {
  topic: Topic;
  questions: Question[];
}

export interface ArenaSubject {
  subject: Subject;
  /** Topics with enough questions for a duel, in course order. */
  topics: ArenaTopic[];
  /** Every Arena question the student's class can see, for the weekly set. */
  weeklyPool: Question[];
}

/** Arena questions in one subject that a student in `classLevel` can see, grouped by topic. */
export function arenaSubject(subject: Subject, classLevel: string): ArenaSubject {
  const scoped = filterSubjectForClass(subject, classLevel);
  const questions = filterQuestionsByClass(getQuestionsForSubject(subject.id), subject, classLevel).filter(isArenaQuestion);
  const byTopic = new Map<string, Question[]>();
  for (const q of questions) {
    const topicId = q.subtopicId.split(".").slice(0, 3).join(".");
    byTopic.set(topicId, [...(byTopic.get(topicId) ?? []), q]);
  }
  const topics = scoped.topics
    .map((topic) => ({ topic, questions: byTopic.get(topic.id) ?? [] }))
    .filter((t) => t.questions.length >= MIN_POOL);
  return { subject, topics, weeklyPool: questions };
}

/** The subjects a student can play, their own first (in the order they chose them). */
export function arenaSubjects(profile: Pick<StudentProfile, "educationLevel" | "classLevel" | "selectedSubjectIds">): ArenaSubject[] {
  const all = getSubjects(profile.educationLevel)
    .map((s) => arenaSubject(s, profile.classLevel))
    .filter((s) => s.topics.length > 0);
  const rank = (s: ArenaSubject) => {
    const i = profile.selectedSubjectIds.indexOf(s.subject.id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return all.sort((a, b) => rank(a) - rank(b));
}

/** Subjects shown on the Arena home: the student's own; anything else is one tap further away. */
export function mineFirst(subjects: ArenaSubject[], selected: string[]): { mine: ArenaSubject[]; others: ArenaSubject[] } {
  return { mine: subjects.filter((s) => selected.includes(s.subject.id)), others: subjects.filter((s) => !selected.includes(s.subject.id)) };
}

export function arenaSubjectById(subjectId: string, classLevel: string): ArenaSubject | null {
  const subject = getSubject(subjectId);
  return subject ? arenaSubject(subject, classLevel) : null;
}

export function hasWeeklySet(s: ArenaSubject): boolean {
  return s.weeklyPool.length >= WEEKLY_SIZE;
}

export function topicIdOf(q: Pick<Question, "subtopicId">): string {
  return q.subtopicId.split(".").slice(0, 3).join(".");
}
