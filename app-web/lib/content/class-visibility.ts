import type { ClassLevel, Question, Subject, Subtopic, Topic } from "./schema";

export function visibleSubtopicIds(subject: Subject, studentClass: string): Set<string> {
  return new Set(
    filterSubjectForClass(subject, studentClass).topics.flatMap((topic) => topic.subtopics.map((subtopic) => subtopic.id)),
  );
}

export function filterQuestionsByClass(questions: Question[], subject: Subject, studentClass: string): Question[] {
  const visible = visibleSubtopicIds(subject, studentClass);
  return questions.filter((question) => visible.has(question.subtopicId));
}

/** Fewer lessons than this for a class is a taster, not a subject the class takes: a few junior lessons in Physics, say. */
const ENOUGH_LESSONS = 5;
/** Whether a class is likely to take a subject, so it can start ticked. Anyone may still choose the others. */
export const usuallyTaken = (subject: Subject, studentClass: string): boolean => visibleSubtopicIds(subject, studentClass).size >= ENOUGH_LESSONS;

const JSS: ClassLevel[] = ["JSS1", "JSS2", "JSS3"];
const SS: ClassLevel[] = ["SS1", "SS2", "SS3"];
/** The two years of a Cambridge IGCSE course. A band of its own: these students never meet JSS or SS lessons, nor the other way round. */
export const IGCSE: ClassLevel[] = ["IGCSE1", "IGCSE2"];
const YEAR: ClassLevel[] = ["Year1", "Year2", "Year3", "Year4", "Year5", "Year6"];
const SECONDARY: ClassLevel[] = [...JSS, ...SS, ...IGCSE];
const ALL_BANDED: ClassLevel[] = [...SECONDARY, ...YEAR];

export function isSecondaryClass(value: string): value is ClassLevel {
  return SECONDARY.includes(value as ClassLevel);
}

function isBandedClass(value: string): value is ClassLevel {
  return ALL_BANDED.includes(value as ClassLevel);
}

function band(level: ClassLevel): "jss" | "ss" | "igcse" | "year" | "other" {
  if (JSS.includes(level)) return "jss";
  if (SS.includes(level)) return "ss";
  if (IGCSE.includes(level)) return "igcse";
  if (YEAR.includes(level)) return "year";
  return "other";
}

function bandList(level: ClassLevel): ClassLevel[] {
  switch (band(level)) {
    case "jss":
      return JSS;
    case "ss":
      return SS;
    case "igcse":
      return IGCSE;
    case "year":
      return YEAR;
    default:
      return ALL_BANDED;
  }
}

function indexInBand(level: ClassLevel): number {
  return bandList(level).indexOf(level);
}

/**
 * A student never sees content from a different band — JSS vs SS vs
 * IGCSE vs undergraduate year. Within a band, a student sees their own class/year and
 * earlier ones (so SS3 can revise SS1 and Year3 can revise Year1, but JSS1
 * cannot jump to JSS3 and Year1 cannot jump to Year3).
 */
export function isClassVisible(studentClass: string, contentClasses: readonly string[]): boolean {
  if (!isBandedClass(studentClass)) return true;
  if (contentClasses.length === 0) return true;

  const studentBand = band(studentClass);
  const inBand = contentClasses.filter((level): level is ClassLevel => isBandedClass(level) && band(level) === studentBand);
  if (inBand.length === 0) return false;

  const studentIndex = indexInBand(studentClass);
  return inBand.some((level) => indexInBand(level) <= studentIndex);
}

export function classLevelsForSubtopic(topic: Topic, subtopic: Subtopic): string[] {
  return subtopic.classLevels && subtopic.classLevels.length > 0 ? subtopic.classLevels : topic.classLevels;
}

export function isTopicVisibleToClass(studentClass: string, topic: Topic): boolean {
  const visibleSubs = topic.subtopics.filter((subtopic) => isClassVisible(studentClass, classLevelsForSubtopic(topic, subtopic)));
  return visibleSubs.length > 0 && isClassVisible(studentClass, topic.classLevels);
}

export function filterTopicsForClass(topics: Topic[], studentClass: string): Topic[] {
  return topics
    .filter((topic) => isTopicVisibleToClass(studentClass, topic))
    .map((topic) => ({
      ...topic,
      subtopics: topic.subtopics.filter((subtopic) => isClassVisible(studentClass, classLevelsForSubtopic(topic, subtopic))),
    }))
    .filter((topic) => topic.subtopics.length > 0);
}

/** Undergraduate courses are never year-filtered: a student who enrols in a course sees all of it. */
export function isYearGated(subject: Subject): boolean {
  return subject.level !== "undergraduate";
}

export function filterSubjectForClass(subject: Subject, studentClass: string): Subject {
  if (!isYearGated(subject)) return subject;
  return { ...subject, topics: filterTopicsForClass(subject.topics, studentClass) };
}

export function filterSubjectsForClass(subjects: Subject[], studentClass: string): Subject[] {
  return subjects
    .map((subject) => filterSubjectForClass(subject, studentClass))
    .filter((subject) => subject.topics.length > 0);
}
