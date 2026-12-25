import "server-only";
import { getContentIndex, getLesson, getSubjects, getSubtopic } from "@/lib/content/loader";
import { classLevelsForSubtopic } from "@/lib/content/class-visibility";
import { learnHref } from "@/lib/content/navigation";
import type { Subject } from "@/lib/content/schema";
import type { SubtopicEntry } from "@/lib/domain/homework/mapping";
import { buildWordIndex, type WordIndex } from "@/lib/domain/homework/word-index";
import type { OfflineTopic } from "@/lib/domain/homework/offline";
import { curriculumOfSubject } from "@/lib/content/curriculum-fit";
import { curriculumOfClass } from "@/lib/domain/student/curriculum";
import type { StudentProfile } from "@/lib/domain/student/types";

/**
 * The curriculum as the homework matcher sees it: the student's own subjects first, then every subject at their
 * level when nothing there fits. Built once per subject and kept (content changes only with a new build).
 */
const bySubject = new Map<string, SubtopicEntry[]>();

function entriesFor(subject: Subject): SubtopicEntry[] {
  const cached = bySubject.get(subject.id);
  if (cached) return cached;
  const entries = subject.topics.flatMap((topic) =>
    topic.subtopics.map((subtopic) => ({
      id: subtopic.id,
      name: subtopic.name,
      topicName: topic.name,
      subjectName: subject.name,
      objectives: subtopic.objectives.map((o) => o.text),
    })),
  );
  bySubject.set(subject.id, entries);
  return entries;
}

export function ownEntries(profile: Pick<StudentProfile, "selectedSubjectIds" | "educationLevel">): SubtopicEntry[] {
  const index = getContentIndex();
  return profile.selectedSubjectIds
    .map((id) => index.subjectById.get(id))
    .filter((s): s is Subject => Boolean(s) && s!.level === profile.educationLevel)
    .flatMap(entriesFor);
}

type Level = Pick<StudentProfile, "educationLevel"> & Partial<Pick<StudentProfile, "classLevel">>;

/** Every subject at this level in the student's own curriculum: an IGCSE question is never placed in an SS lesson, nor the other way round. */
export function levelEntries(profile: Level): SubtopicEntry[] {
  const curriculum = curriculumOfClass(profile.classLevel ?? "");
  return getSubjects(profile.educationLevel)
    .filter((s) => s.level === "undergraduate" || curriculumOfSubject(s) === curriculum)
    .flatMap(entriesFor);
}

const indexes = new WeakMap<object, Map<string, WordIndex>>();

/** The words of every practice question at this level and curriculum, by subtopic. Built the first time homework needs it, then kept. */
export function wordIndex(profile: Level): WordIndex {
  const content = getContentIndex();
  const byLevel = indexes.get(content) ?? new Map<string, WordIndex>();
  indexes.set(content, byLevel);
  const key = `${profile.educationLevel}:${curriculumOfClass(profile.classLevel ?? "")}`;
  const cached = byLevel.get(key);
  if (cached) return cached;
  const built = buildWordIndex(levelEntries(profile), (id) =>
    (content.questionsBySubtopicId.get(id) ?? [])
      .filter((q) => !q.passageId)
      .map((q) => `${q.stem} ${q.options?.find((o) => o.id === q.correctOptionId)?.text ?? ""}`),
  );
  byLevel.set(key, built);
  return built;
}

/** A junior lesson for a senior student, or the other way round. Lessons without a class suit everyone. */
export function isOtherHalf(subtopicId: string, classLevel: string | undefined): boolean {
  if (!classLevel) return false;
  const found = getSubtopic(subtopicId);
  const classes = found ? classLevelsForSubtopic(found.topic, found.subtopic) : [];
  const junior = classLevel.startsWith("JSS");
  return classes.length > 0 && (junior || classLevel.startsWith("SS")) && classes.every((c) => c.startsWith("JSS") !== junior);
}

export function entryById(id: string): SubtopicEntry | null {
  const found = getSubtopic(id);
  if (!found) return null;
  return entriesFor(found.subject).find((e) => e.id === id) ?? null;
}

/** How a mapped subtopic is shown: "Simultaneous equations", "SS2", with a link to its lesson. */
export interface SubtopicView {
  id: string;
  name: string;
  topicName: string;
  subjectName: string;
  /** "SS2", "SS1 to SS3", or a course code for university. */
  levelLabel: string;
  href: string;
  hasLesson: boolean;
}

function levelLabel(subject: Subject, classes: string[]): string {
  if (subject.level === "undergraduate") return subject.courseCode ?? subject.shortName;
  if (classes.length === 0) return subject.shortName;
  if (classes.every((c) => curriculumOfClass(c) === "igcse")) return "Cambridge IGCSE";
  return classes.length === 1 ? classes[0]! : `${classes[0]} to ${classes[classes.length - 1]}`;
}

export function subtopicView(id: string): SubtopicView | null {
  const found = getSubtopic(id);
  if (!found) return null;
  const { subject, topic, subtopic } = found;
  return {
    id,
    name: subtopic.name,
    topicName: topic.name,
    subjectName: subject.name,
    levelLabel: levelLabel(subject, classLevelsForSubtopic(topic, subtopic)),
    href: learnHref(subject, topic, subtopic),
    hasLesson: getLesson(id) !== null,
  };
}

/** What the offline help needs to know about a subtopic: its name, aims and the lesson's summary points. */
export function offlineTopic(id: string | undefined): OfflineTopic | null {
  const found = id ? getSubtopic(id) : null;
  if (!found) return null;
  const lesson = getLesson(found.subtopic.id);
  const keyIdeas = lesson?.blocks.flatMap((b) => (b.type === "summary" ? b.points : [])).slice(0, 5) ?? [];
  return { name: found.subtopic.name, objectives: found.subtopic.objectives.map((o) => o.text), keyIdeas };
}
