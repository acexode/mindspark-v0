import type { Question } from "./schema";

/**
 * The right answer must not give itself away by being the longest option. Writers, and models above all, explain the
 * right answer and leave the wrong ones bare, so a student can score by picking the longest. In real WAEC and JAMB
 * papers the right answer is the longest option about one time in five.
 */

/** For every prompt that asks a model to write multiple-choice questions. */
export const OPTION_LENGTH_RULE =
  "Write all the options of a question in the same form and at about the same length: the right one must not be the longest or the most detailed. " +
  "Keep reasons and qualifications for the explanation, and give the wrong options as much detail as the right one.";

type Options = Pick<Question, "options" | "correctOptionId" | "type">;

/** True when the right answer is plainly the longest: a quarter longer than any other option, and by 8 characters or more. */
export function rightOptionStandsOut(question: Options): boolean {
  const { options, correctOptionId } = question;
  if (question.type !== "mcq" || !options) return false;
  const right = options.find((option) => option.id === correctOptionId)?.text.length ?? 0;
  const longestWrong = Math.max(...options.filter((option) => option.id !== correctOptionId).map((option) => option.text.length));
  return right > longestWrong * 1.25 && right - longestWrong >= 8;
}

export interface OptionLengthCount {
  /** Multiple-choice questions we wrote. Real past papers are left as they were set. */
  written: number;
  standsOut: string[];
}

export function countOptionLengths(questions: Iterable<Question>): Map<string, OptionLengthCount> {
  const bySubject = new Map<string, OptionLengthCount>();
  for (const question of questions) {
    if (question.type !== "mcq" || question.examMeta?.year) continue;
    const subject = question.id.split(".").slice(0, 2).join(".");
    const count = bySubject.get(subject) ?? { written: 0, standsOut: [] };
    count.written++;
    if (rightOptionStandsOut(question)) count.standsOut.push(question.id);
    bySubject.set(subject, count);
  }
  return bySubject;
}
