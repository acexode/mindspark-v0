import type { MathJson } from "./engine";
import { classifyEquationStep, classifyValueStep, type Slip } from "./classify";
import { evaluate, freeSymbols, sameNumber } from "./evaluate";
import { isPlainValue, isSolvedForm } from "./final";
import { checkInequality } from "./inequality-check";
import { readLine, type Equation, type Line } from "./line";
import { checkRewrite, type RewriteGoal } from "./rewrite";
import { missingFrom, sameSet, solutionSet, type SolutionSet } from "./solutions";
import type { Span } from "./spans";
import { checkSystem } from "./system";
import { fnOf, hasRadicalIn, minus, ratio, same } from "./terms";

/**
 * Checks a student's working line by line. Every line must be equivalent to the line before it (or to the question
 * itself, which lets a student reject a root that does not fit after squaring):
 * - solve: the same real solutions;
 * - evaluate: the same value;
 * - system: two linear equations, where every line must be true at their one solution (system.ts);
 * - rewrite: simplify, expand or factorise, where every line must equal the expression (rewrite.ts);
 * - inequality: true for exactly the same numbers (inequality-check.ts).
 * Only the first line that goes wrong is judged; lines after it wait until it is fixed.
 */
export type ProblemKind = "solve" | "evaluate" | "system" | "rewrite" | "inequality";

export interface CheckableProblem {
  kind: ProblemKind;
  /** The question's equation or expression, in LaTeX: line 0. */
  start: string;
  /** The unknown, for "solve" and "inequality". */
  variable?: string;
  /** For "system": the letters asked for (both, unless the question wants one). */
  find?: string[];
  /** For "rewrite": what is asked for, and the key's expression when there is one (never sent to the browser). */
  goal?: RewriteGoal;
  key?: string;
}

export type LineStatus = "ok" | "caution" | "unchecked" | "wrong" | "unreadable" | "waiting";

export interface LineCheck {
  status: LineStatus;
  /** One plain sentence for the student; may hold LaTeX between $ signs. */
  message?: string;
  slip?: Slip;
  /** The line is an answer (x = 3, or a plain value) that fits the question. */
  final?: boolean;
  /** True, with no letters in it, such as putting an answer back in: not a step towards the answer or away from it. */
  aside?: boolean;
}

export interface WorkCheck {
  lines: LineCheck[];
  solved: boolean;
  /** Index of the first line that is wrong or unreadable, or null. */
  firstProblem: number | null;
  /** The answer in LaTeX once the work is finished: the last line, or for "system" the values from wherever they were found. */
  answer?: string;
  /** For "inequality", once finished: the numbers the student's last line allows, to draw on a number line. */
  solution?: Span[];
}

const lineName = (i: number) => (i < 0 ? "the question" : `line ${i + 1}`);
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const SQUARING =
  "Squaring both sides is fine, but it can add a solution that doesn't fit the question. Check each answer in the question at the end.";
const EXTRA_ROOT = "One of these answers doesn't fit the question. Put each one back into the question to see which.";
const TRUSTED = "I can't check this line, so it is taken on trust.";
const SIDE_SUM = "True, but it isn't equal to the question, so it is taken as working on the side.";
const NEED_EQUATION = "Write this line as an equation, with an = sign.";

/** An equation with no letters whose two sides agree. */
function isTrueSum(e: Equation): boolean {
  return freeSymbols(e.lhs).size === 0 && freeSymbols(e.rhs).size === 0 && sameNumber(evaluate(e.lhs), evaluate(e.rhs));
}

function proportional(a: Equation, b: Equation, variable: string): boolean {
  const f = minus(fnOf(a.lhs, variable), fnOf(a.rhs, variable));
  const g = minus(fnOf(b.lhs, variable), fnOf(b.rhs, variable));
  return ratio(g, f) !== null;
}

function wrong(i: number, prevIndex: number, slip: Slip): LineCheck {
  return { status: "wrong", slip, message: `${capital(lineName(i))} doesn't follow from ${lineName(prevIndex)}. ${slip.detail}` };
}

function equationSlip(prev: Equation[], next: Equation[], variable: string, sets: { prev: SolutionSet; next: SolutionSet }): Slip {
  if (prev.length === next.length) {
    for (let k = 0; k < prev.length; k++) {
      const a = solutionSet([prev[k]!], variable);
      const b = solutionSet([next[k]!], variable);
      if (!sameSet(a, b)) return classifyEquationStep(prev[k]!, next[k]!, variable, { prev: a, next: b });
    }
  }
  return classifyEquationStep(prev[0]!, next[0]!, variable, sets);
}

function checkSolve(problem: CheckableProblem, lines: readonly string[]): LineCheck[] {
  const variable = problem.variable ?? "x";
  const start = readLine(problem.start);
  if (start.kind !== "equations") return lines.map(() => ({ status: "unchecked", message: TRUSTED }));
  const original = solutionSet(start.equations, variable);

  let prev: { line: Extract<Line, { kind: "equations" }>; set: SolutionSet; index: number } = { line: start, set: original, index: -1 };
  const out: LineCheck[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = readLine(lines[i]!);
    if (line.kind === "unreadable") return finish(out, lines.length, { status: "unreadable", message: line.reason });
    if (line.kind !== "equations") return finish(out, lines.length, { status: "unreadable", message: NEED_EQUATION });
    // 3(4) + 2 = 14, putting an answer back or working a number out on the side: true, and nothing to compare.
    if (line.equations.every((e) => isTrueSum(e))) {
      out.push({ status: "ok", aside: true });
      continue;
    }
    const set = solutionSet(line.equations, variable);
    const solved = isSolvedForm(lines[i]!, variable);

    const single = prev.line.equations.length === 1 && line.equations.length === 1;
    const fastSame = single && proportional(prev.line.equations[0]!, line.equations[0]!, variable);
    if (fastSame || sameSet(set, prev.set) || sameSet(set, original)) {
      const fits = sameSet(set, original) || (fastSame && original.kind === "unknown");
      if (solved && !fits && set.kind === "finite" && original.kind === "finite") {
        return finish(out, lines.length, { status: "wrong", message: EXTRA_ROOT, slip: { kind: "gained-solution", detail: EXTRA_ROOT } });
      }
      out.push({ status: "ok", final: solved && fits });
    } else if (set.kind === "unknown" || prev.set.kind === "unknown") {
      out.push({ status: "unchecked", message: TRUSTED });
    } else if (
      set.kind === "finite" &&
      prev.set.kind === "finite" &&
      missingFrom(prev.set.roots, set.roots).length === 0 &&
      prev.line.equations.some((e) => hasRadicalIn(e.lhs, variable) || hasRadicalIn(e.rhs, variable))
    ) {
      out.push({ status: "caution", message: SQUARING });
    } else {
      return finish(out, lines.length, wrong(i, prev.index, equationSlip(prev.line.equations, line.equations, variable, { prev: prev.set, next: set })));
    }
    prev = { line, set, index: i };
  }
  return out;
}

function valueOf(part: MathJson, variable: string | undefined): (x: number) => number {
  return variable ? fnOf(part, variable) : () => evaluate(part);
}

function checkEvaluate(problem: CheckableProblem, lines: readonly string[]): LineCheck[] {
  const start = readLine(problem.start);
  if (start.kind !== "expression") return lines.map(() => ({ status: "unchecked", message: TRUSTED }));
  const startJson = start.parts[start.parts.length - 1]!;
  // The line as written, for naming a slip: (6 + 4)/2 stays a fraction rather than becoming 5.
  const asWritten = (line: Line & { kind: "expression" }) => line.raw?.[line.raw.length - 1] ?? line.parts[line.parts.length - 1]!;
  const variable = [...freeSymbols(startJson)][0];
  const target = valueOf(startJson, variable);

  let prevJson = asWritten(start);
  let prevIndex = -1;
  const out: LineCheck[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = readLine(lines[i]!);
    if (line.kind === "unreadable") return finish(out, lines.length, { status: "unreadable", message: line.reason });
    const parts: MathJson[] =
      line.kind === "expression" ? line.parts : line.equations.flatMap((e) => [e.lhs, e.rhs]);
    // 3 × 4 = 12, a sum on the side: true, but not the value being worked out.
    if (line.kind === "equations" && !variable && line.equations.every(isTrueSum) && !sameNumber(evaluate(parts[0]!), target(0))) {
      out.push({ status: "unchecked", message: SIDE_SUM });
      continue;
    }
    for (const part of parts) {
      const value = valueOf(part, variable);
      const fits = variable ? same(value, target) : sameNumber(value(0), target(0));
      if (!fits) {
        const slip = classifyValueStep(prevJson, target(0.37), value(0.37));
        return finish(out, lines.length, wrong(i, prevIndex, slip));
      }
    }
    if (!Number.isFinite(target(0.37))) out.push({ status: "unchecked", message: TRUSTED });
    else out.push({ status: "ok", final: !variable && isPlainValue(lines[i]!) });
    prevJson = line.kind === "expression" ? asWritten(line) : parts[parts.length - 1]!;
    prevIndex = i;
  }
  return out;
}

/** The problem line, then waiting lines for everything after it. */
function finish(out: LineCheck[], total: number, problem: LineCheck): LineCheck[] {
  const at = out.length;
  out.push(problem);
  while (out.length < total) out.push({ status: "waiting", message: `Fix line ${at + 1} first.` });
  return out;
}

function checkLines(problem: CheckableProblem, lines: readonly string[]): { lines: LineCheck[]; answer?: string; solution?: Span[] } {
  if (problem.kind === "inequality") return checkInequality(problem, lines);
  if (problem.kind === "system") return checkSystem(problem, lines);
  if (problem.kind === "rewrite") return { lines: checkRewrite(problem, lines) };
  return { lines: problem.kind === "solve" ? checkSolve(problem, lines) : checkEvaluate(problem, lines) };
}

export function checkWork(problem: CheckableProblem, lines: readonly string[]): WorkCheck {
  const { lines: checked, answer, solution } = checkLines(problem, lines);
  const stopped = checked.length;
  while (checked.length < lines.length) checked.push({ status: "waiting", message: `Fix line ${stopped} first.` });
  const firstProblem = checked.findIndex((l) => l.status === "wrong" || l.status === "unreadable");
  const last = checked.map((l) => !l.aside).lastIndexOf(true);
  const solved = firstProblem === -1 && Boolean(checked[last]?.final);
  return {
    lines: checked,
    solved,
    firstProblem: firstProblem === -1 ? null : firstProblem,
    ...(solved ? { answer: answer ?? lines[last]!, ...(solution ? { solution } : {}) } : {}),
  };
}
