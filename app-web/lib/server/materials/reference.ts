import "server-only";
import { getContentIndex } from "@/lib/content/loader";
import type { Lesson } from "@/lib/content/schema";
import { bestMatch, type Candidate } from "@/lib/domain/materials/reference";

const MAX_REFERENCE_CHARS = 6_000;

/** Flattens the readable parts of a lesson into plain text for a model. Tables, images and interactives are left out. */
export function lessonText(lesson: Lesson): string {
  const lines: string[] = [];
  for (const block of lesson.blocks) {
    if (block.type === "hook") lines.push(block.text);
    else if (block.type === "text") lines.push(block.markdown);
    else if (block.type === "list") lines.push(block.items.map((item) => `- ${item}`).join("\n"));
    else if (block.type === "callout") lines.push(`${block.title}: ${block.text}`);
    else if (block.type === "worked_example") lines.push(`${block.title}: ${block.prompt} Answer: ${block.answer}`);
    else if (block.type === "summary") lines.push(block.points.map((p) => `- ${p}`).join("\n"));
  }
  return lines.join("\n\n");
}

export interface CurriculumReference {
  text: string;
  /** The subtopic it came from, shown to the student. */
  from: string;
}

/**
 * Looks for lesson content on the same topic among the undergraduate courses. Finding it lets the guide be built
 * from reviewed course content instead of the model's memory. Returns null when nothing matches well.
 */
export function curriculumReference(topic: string): CurriculumReference | null {
  const index = getContentIndex();
  const candidates: Candidate<{ subtopicId: string; name: string }>[] = [];
  for (const subject of index.subjects) {
    if (subject.level !== "undergraduate") continue;
    for (const t of subject.topics) {
      for (const subtopic of t.subtopics) {
        if (index.lessonBySubtopicId.has(subtopic.id)) candidates.push({ value: { subtopicId: subtopic.id, name: subtopic.name }, names: [subtopic.name, t.name] });
      }
    }
  }
  const match = bestMatch(topic, candidates);
  if (!match) return null;
  const lesson = index.lessonBySubtopicId.get(match.value.subtopicId);
  const text = lesson ? lessonText(lesson).slice(0, MAX_REFERENCE_CHARS) : "";
  return text.length > 200 ? { text, from: match.value.name } : null;
}

/** A few topics from the student's own courses, offered as one-tap examples under the topic box. */
export function topicSuggestions(subjectIds: string[], limit = 4): string[] {
  const index = getContentIndex();
  const names: string[] = [];
  const subjects = subjectIds.map((id) => index.subjectById.get(id)).filter((s): s is NonNullable<typeof s> => Boolean(s));
  // One from each course in turn, so the chips span the student's courses instead of listing one course.
  for (let round = 0; names.length < limit && round < 4; round++) {
    for (const subject of subjects) {
      const topic = subject.topics[round % Math.max(1, subject.topics.length)];
      const subtopic = topic?.subtopics[0];
      if (subtopic && !names.includes(subtopic.name)) names.push(subtopic.name);
      if (names.length >= limit) break;
    }
  }
  return names;
}
