import type { Question } from "@/lib/content/schema";
import { answerValues, sameValues } from "./answers";
import type { ProblemKind } from "./check";
import { parseLatex, unicodeToLatex } from "./engine";
import { evaluate, freeSymbols, sameNumber } from "./evaluate";
import { isPlainValue, isSolvedForm } from "./final";
import { readInequalityQuestion } from "./inequality-question";
import { readLine } from "./line";
import { plainExpression, readRewrite, rewriteGoal, type RewriteGoal } from "./rewrite";
import { solutionSet } from "./solutions";
import { readSystem } from "./system";
import { lettersWanted, pairValues, systemStart } from "./system-question";

/**
 * Which problems the workspace can take, built from content by code. A bank question is offered only when its maths
 * can be read, it is a kind the checker follows, and the answer the workspace would reach is exactly the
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
  /** "system": the letters asked for. */
  find?: string[];
  /** "rewrite": simplify, expand or factorise. */
  goal?: RewriteGoal;
  subtopicId?: string;
  questionId?: string;
}

/** Server only: the problem with the answer it must reach. Never sent to the browser (see `toPublicProblem`). */
export interface KeyedProblem extends WorkspaceProblem {
  /** The roots (solve), the single value (evaluate) or the values of the letters asked for (system) or the end numbers (inequality); empty for rewrite. */
  answer: number[];
  /** The key's expression in LaTeX (rewrite). */
  key?: string;
}

export function toPublicProblem(problem: KeyedProblem): WorkspaceProblem {
  const copy: Partial<KeyedProblem> = { ...problem };
  delete copy.answer;
  delete copy.key;
  return copy as WorkspaceProblem;
}

const MATHS_MARKS = /\$\$?|\\\(|\\\)/g;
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

type Found = Omit<KeyedProblem, "ref">;

function systemProblem(statement: string, key: string | null): Found | null {
  if (key === null || !/\b(solve|find|values? of|if|satisf|determine)/i.test(statement)) return null;
  const start = systemStart(statement, mathSegments(statement));
  const system = start ? readSystem(start) : null;
  if (!start || !system) return null;
  const both = pairValues(key, system.letters);
  const find = both ? [...system.letters] : lettersWanted(statement, system.letters);
  const one = both ? null : answerValues(key);
  const fits = both
    ? find.every((l) => sameNumber(both[l]!, system.solution[l]!, 1e-6))
    : find.length === 1 && one?.length === 1 && sameNumber(one[0]!, system.solution[find[0]!]!, 1e-6);
  return fits ? { kind: "system", statement, start, find, answer: find.map((l) => system.solution[l]!) } : null;
}

function inequalityProblem(statement: string, key: string | null): Found | null {
  const found = key === null ? null : readInequalityQuestion(statement, mathSegments(statement), key);
  return found ? { kind: "inequality", statement, start: found.start, variable: found.variable, answer: found.ends } : null;
}

function rewriteProblem(statement: string, segment: string | null, key: string | null): Found | null {
  const goal = rewriteGoal(statement);
  const start = segment ?? plainExpression(statement);
  if (!goal || !start || key === null) return null;
  const found = readRewrite(start, goal, unicodeToLatex(key.replace(MATHS_MARKS, " ")).trim());
  return found ? { kind: "rewrite", statement, answer: [], ...found } : null;
}

export function problemFromQuestion(question: Question): KeyedProblem | null {
  if (!["mcq", "numeric", "short_answer"].includes(question.type) || question.media || question.passageId) return null;
  const start = problemSegment(question.stem);
  const key = keyText(question);
  const found =
    (start ? (solveProblem(start, question.stem, key) ?? evaluateProblem(start, question.stem, key)) : null) ??
    inequalityProblem(question.stem, key) ??
    systemProblem(question.stem, key) ??
    rewriteProblem(question.stem, start, key);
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
  const statement = input.statement;
  const verb = /\b(solve|find|evaluate|simplify)\b/i.test(statement) ? statement : `Solve: ${statement}`;
  const found =
    (start ? (solveProblem(start, verb, input.finalAnswer) ?? evaluateProblem(start, `Evaluate ${verb}`, input.finalAnswer)) : null) ??
    inequalityProblem(verb, input.finalAnswer) ??
    systemProblem(verb, input.finalAnswer) ??
    rewriteProblem(statement, start, input.finalAnswer);
  if (!found) return null;
  return { ...found, statement, ref: `ex:${input.id}`, subtopicId: input.subtopicId };
}
