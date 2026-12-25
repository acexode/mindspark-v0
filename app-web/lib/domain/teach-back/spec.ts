import type { Lesson, Subtopic } from "@/lib/content/schema";
import type { StudentProfile } from "@/lib/domain/student/types";
import { isIgcse } from "@/lib/domain/student/curriculum";
import type { TeachBackSpec } from "./types";

/** Who the student is asked to explain it to, by level: always someone a little behind them. */
export function audienceFor(profile: Pick<StudentProfile, "educationLevel" | "classLevel">): string {
  if (profile.educationLevel === "undergraduate") return "a first-year student who missed the lecture";
  if (isIgcse(profile)) return "a student in the year below you";
  if (/^JSS/i.test(profile.classLevel)) return "a younger cousin";
  return "a JSS1 student";
}

export function audienceLine(audience: string): string {
  return `Explain it as if to ${audience}: plain words, one idea at a time.`;
}

/**
 * The spec for a subtopic. Written key points win; without them the points are the subtopic's objectives and only
 * a model can mark them, so `modelAvailable` decides whether there is anything to offer at all (null: hide it).
 */
export function buildSpec(
  subtopic: Pick<Subtopic, "id" | "name" | "objectives">,
  lesson: Pick<Lesson, "teachBack"> | undefined,
  audience: string,
  modelAvailable: boolean,
): TeachBackSpec | null {
  const written = lesson?.teachBack;
  if (written) {
    return {
      subtopicId: subtopic.id,
      prompt: `${written.prompt.trim()} ${audienceLine(audience)}`,
      source: "content",
      points: written.keyPoints.map((p) => ({ id: p.id, text: p.text, ask: p.ask, accept: p.accept })),
      errors: written.commonErrors,
    };
  }
  if (!modelAvailable || subtopic.objectives.length === 0) return null;
  const objectives = subtopic.objectives.slice(0, 6);
  return {
    subtopicId: subtopic.id,
    prompt: `In your own words, explain ${subtopic.name.toLowerCase()}. Try to cover everything this lesson set out to teach. ${audienceLine(audience)}`,
    source: "objectives",
    points: objectives.map((o, i) => ({ id: `kp${i + 1}`, text: o.text, accept: [] })),
    errors: [],
  };
}

/** Whether the feature has anything to offer for this lesson. Hidden with no written key points and no model. */
export function teachBackOffered(lesson: Pick<Lesson, "teachBack"> | undefined, modelAvailable: boolean): boolean {
  return Boolean(lesson?.teachBack) || modelAvailable;
}

const MAX_LESSON_CHARS = 5000;

/**
 * The lesson's own words for the marking model: what we taught, so it judges against that and nothing else.
 * Text, callouts, worked examples and the summary, capped so a small local model can read it.
 */
export function lessonText(lesson: Pick<Lesson, "title" | "blocks"> | undefined): string {
  if (!lesson) return "";
  const parts: string[] = [`Lesson: ${lesson.title}`];
  for (const block of lesson.blocks) {
    if (block.type === "text") parts.push(block.markdown);
    else if (block.type === "callout") parts.push(`${block.title}: ${block.text}`);
    else if (block.type === "math") parts.push(block.caption ? `${block.latex} (${block.caption})` : block.latex);
    else if (block.type === "list") parts.push(block.items.map((item) => `- ${item}`).join("\n"));
    else if (block.type === "worked_example") parts.push(`Example: ${block.prompt}\n${block.steps.map((s) => s.text).join("\n")}\nAnswer: ${block.answer}`);
    else if (block.type === "summary") parts.push(`Summary:\n${block.points.map((p) => `- ${p}`).join("\n")}`);
  }
  const text = parts.join("\n\n");
  return text.length > MAX_LESSON_CHARS ? `${text.slice(0, MAX_LESSON_CHARS)}…` : text;
}
