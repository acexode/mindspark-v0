import type { Question } from "@/lib/content/schema";
import { gradeAnswer, type GradeResult } from "@/lib/domain/assessment/grading";
import { OFFLINE_QUESTION_TYPES, type OfflineEvent, type PackQuestion } from "./types";

type Given = Pick<Extract<OfflineEvent, { k: "answer" }>, "opt" | "value">;

export const isOfflineType = (type: string): boolean => (OFFLINE_QUESTION_TYPES as readonly string[]).includes(type);

/** Whether something was actually answered: an option the question has, or something typed. */
export function isAnswered(question: Pick<Question, "type" | "options">, given: Given): boolean {
  if (question.type === "mcq" || question.type === "true_false") return (question.options ?? []).some((option) => option.id === given.opt);
  return (given.value ?? "").trim() !== "";
}

/** Marks an answer with the key in the pack, by the same rules as the server. */
export function gradePackQuestion(question: PackQuestion, given: Given): GradeResult {
  return gradeAnswer(question as Question, { optionId: given.opt, value: given.value });
}
