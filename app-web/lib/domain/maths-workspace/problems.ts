import type { Question } from "@/lib/content/schema";
import { answerValues, sameValues } from "./answers";
import type { ProblemKind } from "./check";
import { parseLatex, unicodeToLatex } from "./engine";
import { evaluate, freeSymbols, sameNumber } from "./evaluate";
import { isPlainValue, isSolvedForm } from "./final";
import { readLine } from "./line";
import { solutionSet } from "./solutions";

/**
 * Which problems the workspace can take, built from content by code. A bank question is offered only when its maths
 * can be read, it has one unknown (or none, for "evaluate"), and the answer the workspace would reach is exactly the
 * answer key. That last check is what makes the list safe: a question whose stem and key disagree with our reading
 * is left out rather than marked wrongly.
 */
export interface WorkspaceProblem {
  /** "q:<question id>" for a bank question, "ex:<id>" for one handed over from elsewhere (a worked example). */
  ref: string;
  kind: ProblemKind;
  /** What the student reads: the question stem, which may hold maths between $ signs. */
  statement: string;
  /** The question's equation or expression in LaTeX: line 0 of the working. */
  start: string;
  variable?: string;
  subtopicId?: string;
  questionId?: string;
}

/** Server only: the problem with the answer it must reach. Never sent to the browser (see `toPublicProblem`). */
export interface KeyedProblem extends WorkspaceProblem {
  /** The roots (solve) or the single value (evaluate). */
  answer: number[];
}

export function toPublicProblem(problem: KeyedProblem): WorkspaceProblem {
  const copy: Partial<KeyedProblem> = { ...problem };
  delete copy.answer;
  return copy as WorkspaceProblem;
}

const SEGMENT = /\$\$([^$]+)\$\$|\$([^$]+)\$|\\\(([\s\S]+?)\\\)/g;
const SOLVE_WORDS = /\b(solve|find|value of|roots?|satisf|what is|determine|calculate)\b/i;
const EVALUATE_WORDS = /\b(evaluate|simplify|calculate|work out|find the value|what is the value|express .* as a (single )?(number|fraction))\b/i;

export function mathSegments(text: string): string[] {
  return [...text.matchAll(SEGMENT)].map((m) => (m[1] ?? m[2] ?? m[3] ?? "").trim()).filter(Boolean);
}

/** Older past papers write the maths as plain text: "Solve the equation (x − 2)(x − 3) = 12". */
const PLAIN_SOLVE = /^(?:solve|find the solution of)(?: the(?: following)? equation)?\s*:?\s*([^?]*?=[^?]*?)\.?\s*$/i;

/** The one piece of maths a question is about; a lone letter ("for $x$") is a name, not the problem. */
function problemSegment(stem: string): string | null {
  const segments = mathSegments(stem).filter((s) => !/^[a-z]$/i.test(s));
  if (segments.length === 1) return segments[0]!;
  if (segments.length > 0) return null;
  const plain = PLAIN_SOLVE.exec(stem.replace(/\s+/g, " ").trim());
  return plain ? unicodeToLatex(plain[1]!.replace(/[−–]/g, "-")).trim() : null;
}

function keyText(question: Question): string | null {
  if (question.type === "numeric" || question.type === "short_answer") return question.correctValue === undefined ? null : String(question.correctValue);
  if (question.type === "mcq") return question.options?.find((o) => o.id === question.correctOptionId)?.text ?? null;
  return null;
}

function solveProblem(start: string, statement: string, key: string | null): Omit<KeyedProblem, "ref"> | null {
  const line = readLine(start);
  if (line.kind !== "equations" || line.equations.length !== 1) return null;
  const symbols = new Set([...freeSymbols(line.equations[0]!.lhs), ...freeSymbols(line.equations[0]!.rhs)]);
  if (symbols.size !== 1) return null;
  const variable = [...symbols][0]!;
  if (isSolvedForm(start, variable) || !SOLVE_WORDS.test(statement)) return null;
  const set = solutionSet(line.equations, variable);
  if (set.kind !== "finite" || set.roots.length === 0 || set.roots.length > 4) return null;
  const answer = key === null ? null : answerValues(key, variable);
  if (!answer || !sameValues(answer, set.roots)) return null;
  return { kind: "solve", statement, start, variable, answer: set.roots };
}

function evaluateProblem(start: string, statement: string, key: string | null): Omit<KeyedProblem, "ref"> | null {
  if (!EVALUATE_WORDS.test(statement) || isPlainValue(start)) return null;
  const json = parseLatex(start);
  if (json === null || freeSymbols(json).size > 0) return null;
  const value = evaluate(json);
  const answer = key === null ? null : answerValues(key);
  if (!Number.isFinite(value) || !answer || answer.length !== 1 || !sameNumber(answer[0]!, value, 1e-6)) return null;
  return { kind: "evaluate", statement, start, answer: [value] };
}

export function problemFromQuestion(question: Question): KeyedProblem | null {
  if (!["mcq", "numeric", "short_answer"].includes(question.type) || question.media || question.passageId) return null;
  const start = problemSegment(question.stem);
  if (!start) return null;
  const key = keyText(question);
  const found = solveProblem(start, question.stem, key) ?? evaluateProblem(start, question.stem, key);
  if (!found) return null;
  return { ...found, ref: `q:${question.id}`, questionId: question.id, subtopicId: question.subtopicId };
}

/**
 * The entry point for a problem that is not a bank question (a worked example's "try it yourself"): a statement,
 * the maths to start from (or the one piece of maths in the statement) and the known final answer ("x = 3",
 * "x = 2 or x = 3", "8"). Null when the answer does not follow from the start. Nothing is graded for these.
 */
export function problemFromStatement(input: { id: string; statement: string; start?: string; finalAnswer: string; subtopicId?: string }): KeyedProblem | null {
  const start = input.start ?? problemSegment(input.statement);
  if (!start) return null;
  const statement = input.statement;
  const verb = /\b(solve|find|evaluate|simplify)\b/i.test(statement) ? statement : `Solve: ${statement}`;
  const found = solveProblem(start, verb, input.finalAnswer) ?? evaluateProblem(start, `Evaluate ${verb}`, input.finalAnswer);
  if (!found) return null;
  return { ...found, statement, ref: `ex:${input.id}`, subtopicId: input.subtopicId };
}
