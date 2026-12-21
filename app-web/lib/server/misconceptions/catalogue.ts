import "server-only";
import { getMisconception, getQuestionById, getQuestions, getWorkedExample, getWorkedExamples } from "@/lib/content/loader";
import type { Misconception } from "@/lib/content/misconception-schema";
import type { Question } from "@/lib/content/schema";
import type { WorkedExample } from "@/lib/content/examples-schema";
import type { HitLookup } from "@/lib/domain/misconceptions/detect";

/**
 * Content lookups for misconception detection, from whatever catalogue a subject has. Option maps are answer-key
 * fields, read here on the server only.
 */
export const hitLookup: HitLookup = {
  forAnswer: (questionId, optionId) => getQuestionById(questionId)?.optionMisconceptions?.[optionId] ?? null,
  forPrediction: (exampleId, step, optionId) => getWorkedExample(exampleId)?.steps[step]?.predict?.optionMisconceptions?.[optionId] ?? null,
};

/** A question the check and the fix-it pathway can ask: options, marks itself, no shared passage to read first. */
function askable(question: Question): boolean {
  return question.type === "mcq" && Boolean(question.correctOptionId) && (question.options?.length ?? 0) >= 2 && !question.passageId;
}

/** Bank questions in the misconception's subtopics with an option that maps to it: the probe pool, in bank order. */
export function probePool(misconception: Misconception): Question[] {
  return misconception.subtopicIds.flatMap((sub) =>
    getQuestions(sub).filter((q) => askable(q) && Object.values(q.optionMisconceptions ?? {}).includes(misconception.id)),
  );
}

/** Other askable questions in the same subtopics, for when the pool runs short. */
export function subtopicQuestions(misconception: Misconception): Question[] {
  return misconception.subtopicIds.flatMap((sub) => getQuestions(sub).filter(askable));
}

/** A worked example for the fix-it pathway: one that names this misconception first, else the first in its subtopics. */
export function remedyExample(misconception: Misconception): WorkedExample | null {
  const examples = misconception.subtopicIds.flatMap((sub) => getWorkedExamples(sub));
  return examples.find((e) => e.misconceptionIds.includes(misconception.id)) ?? examples[0] ?? null;
}

export { getMisconception };
