import "server-only";
import { getLesson, idSlug, resolveSubjectSlug, resolveSubtopicSlug, resolveTopicSlug } from "@/lib/content/loader";
import { classLevelsForSubtopic, isClassVisible, isYearGated } from "@/lib/content/class-visibility";
import type { Lesson, Subject, Subtopic, Topic } from "@/lib/content/schema";
import { progressionContextFor, subjectProgression } from "@/lib/content/topic-progress";
import type { StudentProfile } from "@/lib/domain/student/types";

export interface LessonScope {
  subject: Subject;
  topic: Topic;
  subtopic: Subtopic;
  lesson: Lesson | null;
  lessonHref: string;
  topicHref: string;
  /** Set when the topic is locked for this student; skills then point back to the lesson page, which explains why. */
  locked: boolean;
}

/**
 * Resolves `/learn/[subject]/[topic]/[subtopic]` for a skill page with the
 * same visibility rules as the lesson page, so a skill never shows a lesson
 * the student could not open.
 */
export function resolveLessonScope(
  profile: StudentProfile,
  slugs: { subject: string; topic: string; subtopic: string },
): LessonScope | null {
  const subject = resolveSubjectSlug(slugs.subject, profile.educationLevel);
  if (!subject) return null;
  const topic = resolveTopicSlug(subject, slugs.topic);
  if (!topic) return null;
  const subtopic = resolveSubtopicSlug(topic, slugs.subtopic);
  if (!subtopic) return null;
  if (isYearGated(subject) && !isClassVisible(profile.classLevel, classLevelsForSubtopic(topic, subtopic))) return null;

  const progression = subjectProgression(subject, progressionContextFor(profile));
  return {
    subject,
    topic,
    subtopic,
    lesson: getLesson(subtopic.id),
    lessonHref: lessonHref(subject.id, topic.id, subtopic.id),
    topicHref: `/library/${idSlug(subject.id)}/${idSlug(topic.id)}`,
    locked: !progression.isUnlocked(topic.id),
  };
}

export function lessonHref(subjectId: string, topicId: string, subtopicId: string): string {
  return `/learn/${idSlug(subjectId)}/${idSlug(topicId)}/${idSlug(subtopicId)}`;
}

export function skillHref(lessonPath: string, skillId: string): string {
  return `${lessonPath}/skills/${skillId}`;
}
