import type { PublicQuestion } from "@/lib/content/schema";
import { partitionByAnswered } from "@/lib/domain/student/coverage";
import type { OfflinePack, PackLesson, PackQuestion } from "./types";

/** Reading a saved topic: its lessons in order, their quick checks, and what a practice draws on. Pure. */

export interface LessonPlace {
  lesson: PackLesson;
  /** 1 for the first. */
  number: number;
  total: number;
  /** The nearest ones with something to read. */
  before: PackLesson | null;
  after: PackLesson | null;
}

export function placeOfLesson(pack: OfflinePack, slug: string): LessonPlace | null {
  const index = pack.lessons.findIndex((entry) => entry.slug === slug);
  const lesson = pack.lessons[index];
  if (!lesson) return null;
  return {
    lesson,
    number: index + 1,
    total: pack.lessons.length,
    before: pack.lessons.slice(0, index).reverse().find((entry) => entry.lesson) ?? null,
    after: pack.lessons.slice(index + 1).find((entry) => entry.lesson) ?? null,
  };
}

/** The questions a lesson stops to ask, in the order it asks them. One that cannot be marked here is left out. */
export function checksOf(pack: OfflinePack, lesson: PackLesson): PackQuestion[] {
  return (lesson.lesson?.blocks ?? []).flatMap((block) => {
    const question = block.type === "check" ? pack.questions.find((entry) => entry.id === block.questionId) : undefined;
    return question ? [question] : [];
  });
}

export const questionsOf = (pack: OfflinePack, subtopicId: string): PackQuestion[] => pack.questions.filter((question) => question.subtopicId === subtopicId);

/** What a practice draws on: one lesson's questions or the whole topic's, the ones not answered here yet before the rest. */
export function practicePool(pack: OfflinePack, lessonSlug: string | null, practised: readonly string[]): { questions: PackQuestion[]; revisiting: boolean } {
  const lesson = lessonSlug ? pack.lessons.find((entry) => entry.slug === lessonSlug) : null;
  if (lessonSlug && !lesson) return { questions: [], revisiting: false };
  return partitionByAnswered(lesson ? questionsOf(pack, lesson.subtopicId) : pack.questions, new Set(practised));
}

const KEY = new Set(["explanation", "correctOptionId", "correctValue", "tolerance", "distractorRationale"]);

/** A question as the card takes it, without its key. The device has the key anyway; the card has no business with it. */
export function withoutKey(question: PackQuestion): PublicQuestion {
  return Object.fromEntries(Object.entries(question).filter(([field]) => !KEY.has(field))) as unknown as PublicQuestion;
}

/** University students work in modules, take shorter practices and are not shown XP (lib/domain/student/experience.ts). */
export const isUniversity = (subjectId: string): boolean => subjectId.startsWith("ug.");
