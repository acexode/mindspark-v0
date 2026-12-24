import type { Question } from "@/lib/content/schema";
import type { SubmittedAnswer } from "@/lib/domain/assessment/grading";
import { matchOption } from "./answers";
import { evaluate } from "./evaluate";
import { readLine } from "./line";
import type { KeyedProblem, WorkspaceProblem } from "./problems";
import { solutionSet } from "./solutions";

/**
 * The final line turned into the answer a student would have given in practice, so it is graded by the same code:
 * the option it amounts to for a multiple-choice question, the number for a numeric one. Null when the line is not
 * an answer we can read.
 */
export function answerFromLine(
  problem: Pick<KeyedProblem, "kind" | "variable"> & Partial<Pick<KeyedProblem, "answer">>,
  question: Pick<Question, "type" | "options" | "correctOptionId">,
  line: string,
): SubmittedAnswer | null {
  // Finished work of these kinds has reached the key (that is what "finished" means there), often over several lines.
  if (problem.kind === "system" || problem.kind === "rewrite" || problem.kind === "inequality") {
    if (question.type === "mcq") return { optionId: question.correctOptionId };
    return problem.kind !== "inequality" && problem.answer?.length === 1 ? { value: problem.answer[0]! } : null;
  }
  const values = valuesOf(problem, line);
  if (!values || values.length === 0) return null;
  if (question.type === "mcq") return { optionId: matchOption(question.options ?? [], question.correctOptionId, values, problem.variable) };
  if (question.type === "numeric" || question.type === "short_answer") return values.length === 1 ? { value: values[0]! } : null;
  return null;
}

function valuesOf(problem: Pick<WorkspaceProblem, "kind" | "variable">, line: string): number[] | null {
  const read = readLine(line);
  if (problem.kind === "solve") {
    if (read.kind !== "equations") return null;
    const set = solutionSet(read.equations, problem.variable ?? "x");
    return set.kind === "finite" ? set.roots : null;
  }
  const last = read.kind === "expression" ? read.parts[read.parts.length - 1] : read.kind === "equations" ? read.equations[0]!.rhs : undefined;
  if (last === undefined) return null;
  const value = evaluate(last);
  return Number.isFinite(value) ? [Math.round(value * 1e9) / 1e9] : null;
}
