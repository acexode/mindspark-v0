import type { SavedTopic } from "@/features/offline/device";
import type { OfflinePack, PackLesson, PackQuestion } from "@/lib/domain/offline/types";

/** A small saved topic for tests: two written lessons and one with none, and a question or two in each. */

const TOPIC = "sec.maths.sums";
const sub = (slug: string) => `${TOPIC}.${slug}`;

export function packQuestion(slug: string, n: number, more: Partial<PackQuestion> = {}): PackQuestion {
  return {
    id: `${sub(slug)}.q00${n}`,
    subtopicId: sub(slug),
    type: "mcq",
    stem: `Question ${n} of ${slug}`,
    options: [
      { id: "a", text: "Right one" },
      { id: "b", text: "Wrong one" },
    ],
    difficulty: 1,
    correctOptionId: "a",
    explanation: `Why ${slug} ${n} is so.`,
    ...more,
  } as PackQuestion;
}

const lesson = (slug: string, name: string, check?: string): PackLesson => ({
  subtopicId: sub(slug),
  slug,
  name,
  lesson: {
    id: sub(slug),
    subtopicId: sub(slug),
    title: `All about ${name.toLowerCase()}`,
    estimatedMinutes: 5,
    blocks: [{ type: "paragraph", text: `Words on ${slug}.` }, ...(check ? [{ type: "check", questionId: check }] : [])],
  } as unknown as PackLesson["lesson"],
});

export function offlinePack(more: Partial<OfflinePack> = {}): OfflinePack {
  return {
    format: 1,
    id: TOPIC,
    version: "v1",
    subject: { id: "sec.maths", slug: "maths", name: "Maths", accentColor: "#1d4ed8" },
    topic: { slug: "sums", name: "Sums", summary: "Adding up.", order: 1 },
    lessons: [lesson("adding", "Adding", `${sub("adding")}.q001`), { subtopicId: sub("empty"), slug: "empty", name: "Empty", lesson: null }, lesson("taking", "Taking away")],
    questions: [packQuestion("adding", 1), packQuestion("adding", 2), packQuestion("taking", 1)],
    passages: {},
    revision: null,
    assets: [],
    lockedBy: null,
    passMark: 50,
    ...more,
  } as OfflinePack;
}

export function savedTopic(pack: OfflinePack = offlinePack(), more: Partial<SavedTopic> = {}): SavedTopic {
  return {
    id: pack.id,
    version: pack.version,
    subject: pack.subject,
    topic: pack.topic,
    lessons: pack.lessons.filter((entry) => entry.lesson).length,
    questions: pack.questions.length,
    bytes: 20_000,
    savedAt: "2026-12-25T10:00:00Z",
    lockedBy: pack.lockedBy,
    ...more,
  };
}
