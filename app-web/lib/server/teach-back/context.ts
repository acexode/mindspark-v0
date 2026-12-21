import "server-only";
import { getLesson, getSubtopic } from "@/lib/content/loader";
import type { Lesson, Subject, Subtopic, Topic } from "@/lib/content/schema";
import { audienceFor, buildSpec, lessonText } from "@/lib/domain/teach-back/spec";
import type { TeachBackSpec } from "@/lib/domain/teach-back/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { teachBackModelAvailable } from "./model";

export interface TeachBackContext {
  subject: Subject;
  topic: Topic;
  subtopic: Subtopic;
  lesson: Lesson;
  spec: TeachBackSpec;
  audience: string;
  lessonText: string;
  modelAvailable: boolean;
}

/** Everything a teach-back page or action needs for a subtopic, or null when there is nothing to offer. */
export async function teachBackContext(subtopicId: string, profile: StudentProfile): Promise<TeachBackContext | null> {
  const entry = getSubtopic(subtopicId);
  const lesson = entry ? getLesson(subtopicId) : null;
  if (!entry || !lesson) return null;
  const modelAvailable = await teachBackModelAvailable();
  const audience = audienceFor(profile);
  const spec = buildSpec(entry.subtopic, lesson, audience, modelAvailable);
  if (!spec) return null;
  return { ...entry, lesson, spec, audience, lessonText: lessonText(lesson), modelAvailable };
}
