import "server-only";
import { getContentIndex } from "@/lib/content/loader";
import { MIN_TEXT_CHARS, prepareText } from "@/lib/domain/materials/sections";
import { OUTLINE_KEEP_CHARS, outlineBrief, outlineDocument, SECTION_KEEP_CHARS } from "@/lib/domain/viva/outline";
import type { VivaKind, VivaSection, VivaSourceInfo } from "@/lib/domain/viva/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { lessonText } from "@/lib/server/materials/reference";

/**
 * What the panel reads, built from what the student brought: an uploaded or pasted document, a module of one of
 * their courses (an oral exam reads our own lessons), a few lines about themselves, or a set topic.
 */
export class SourceError extends Error {}

export interface BuiltSource {
  title: string;
  info: VivaSourceInfo;
  sections: VivaSection[];
}

export const MIN_BRIEF_CHARS = 80;
export const MAX_BRIEF_CHARS = 2_500;
export const MAX_TOPIC_CHARS = 200;

export function fromDocument(text: string, title: string, fileName?: string): BuiltSource {
  const clean = prepareText(text);
  if (clean.length < MIN_TEXT_CHARS * 3) throw new SourceError("There is not enough in that document for a panel to question. Add more of it, or upload the whole file.");
  const sections = outlineDocument(clean);
  const kept = sections.reduce((n, s) => n + s.text.length, 0);
  return {
    title,
    sections,
    info: { kind: "document", ...(fileName ? { fileName } : {}), totalChars: clean.length, truncated: clean.length > OUTLINE_KEEP_CHARS || kept < clean.length * 0.6 },
  };
}

export function fromBrief(text: string): BuiltSource {
  const clean = prepareText(text);
  if (clean.length < MIN_BRIEF_CHARS) throw new SourceError("Write a few more lines about yourself, so the panel has something to ask about.");
  if (clean.length > MAX_BRIEF_CHARS) throw new SourceError(`Keep it under ${MAX_BRIEF_CHARS.toLocaleString("en")} characters: a short paragraph or two is plenty.`);
  return { title: "Interview practice", sections: outlineBrief(clean), info: { kind: "brief", totalChars: clean.length, truncated: false } };
}

export function fromTopic(topic: string): BuiltSource {
  const clean = prepareText(topic).replace(/\s+/g, " ");
  if (clean.length < 8) throw new SourceError("Type the topic you will speak on.");
  if (clean.length > MAX_TOPIC_CHARS) throw new SourceError("That topic is too long. Use the title only.");
  return {
    title: clean,
    sections: [{ id: "s1", title: "Your topic", text: clean, askable: true }],
    info: { kind: "topic", topic: clean, totalChars: clean.length, truncated: false },
  };
}

export interface CourseOption {
  courseId: string;
  name: string;
  modules: Array<{ id: string; name: string; lessons: number }>;
}

/** The student's own courses and their modules that have lessons to be examined on. */
export function courseOptions(profile: Pick<StudentProfile, "selectedSubjectIds">): CourseOption[] {
  const index = getContentIndex();
  const out: CourseOption[] = [];
  for (const id of profile.selectedSubjectIds) {
    const subject = index.subjectById.get(id);
    if (!subject) continue;
    const modules = subject.topics
      .map((t) => ({ id: t.id, name: t.name, lessons: t.subtopics.filter((s) => index.lessonBySubtopicId.has(s.id)).length }))
      .filter((m) => m.lessons > 0);
    if (modules.length > 0) out.push({ courseId: subject.id, name: subject.name, modules });
  }
  return out;
}

/** An oral exam reads the module's own lessons, one section per unit. */
export function fromCourse(profile: Pick<StudentProfile, "selectedSubjectIds">, courseId: string, topicId: string): BuiltSource {
  if (!profile.selectedSubjectIds.includes(courseId)) throw new SourceError("Choose one of your own courses.");
  const index = getContentIndex();
  const found = index.topicById.get(topicId);
  if (!found || found.subject.id !== courseId) throw new SourceError("Choose a module from that course.");
  const sections: VivaSection[] = [];
  for (const subtopic of found.topic.subtopics) {
    const lesson = index.lessonBySubtopicId.get(subtopic.id);
    const text = lesson ? prepareText(lessonText(lesson)).slice(0, SECTION_KEEP_CHARS) : "";
    if (text.length >= MIN_TEXT_CHARS) sections.push({ id: `s${sections.length + 1}`, title: subtopic.name, text, askable: true });
  }
  if (sections.length === 0) throw new SourceError("That module has no lessons yet, so there is nothing to be examined on. Choose another.");
  return {
    title: `${found.subject.name}: ${found.topic.name}`,
    sections,
    info: { kind: "course", courseId, topicId, totalChars: sections.reduce((n, s) => n + s.text.length, 0), truncated: false },
  };
}

/** A default title for a document session: the name the student gave, else the file name, else the kind. */
export function documentTitle(kind: VivaKind, given: string, fileName?: string): string {
  const name = given.trim() || (fileName ? fileName.replace(/\.[^.]+$/, "") : "") || kind.title;
  return name.slice(0, 120);
}
