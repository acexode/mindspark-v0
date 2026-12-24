import type { CheckableProblem, LineCheck } from "./check";
import { inequalitySlip } from "./inequality-slips";
import { hasSign, isAnswer, isTrueAt, readInequality, spansOf, comparisonsIn, type Inequality } from "./inequality";
import { freeSymbols, sameNumber } from "./evaluate";
import { readLine } from "./line";
import { satisfies, solutionSet } from "./solutions";
import { endsOf, sameSpans, type Span } from "./spans";

/**
 * Working on an inequality. Every line must be true for exactly the same numbers as the line before it (or the
 * question). When the question is two inequalities at once, each may be worked on its own; it is finished only when
 * one line says it all.
 */
const TRUSTED = "I can't check this line, so it is taken on trust.";
const KEEP_SIGN = "This is an inequality, so keep $<$, $>$, $\\le$ or $\\ge$ between the two sides.";

export function checkInequality(problem: CheckableProblem, lines: readonly string[]): { lines: LineCheck[]; solution?: Span[] } {
  const variable = problem.variable ?? "x";
  const start = readInequality(problem.start);
  const target = typeof start === "string" ? null : spansOf(start, variable);
  if (typeof start === "string" || !target) return { lines: lines.map(() => ({ status: "unchecked", message: TRUSTED })) };

  // 2x + 1 > 5 and x − 3 < 2: either one on its own is honest working.
  const pieces = start.length === 1 && start[0]!.length > 1 ? start[0]!.map((c) => ({ line: [[c]] as Inequality, set: spansOf([[c]], variable) })) : [];
  let last: { line: Inequality; set: Span[]; index: number } = { line: start, set: target, index: -1 };
  const out: LineCheck[] = [];
  let solution: Span[] | undefined;

  for (const [i, latex] of lines.entries()) {
    if (!hasSign(latex)) {
      const side = besideTheLine(latex, variable, target, start);
      out.push(side);
      if (side.status === "unreadable") return { lines: out };
      continue;
    }
    const line = readInequality(latex);
    if (typeof line === "string") return { lines: [...out, { status: "unreadable", message: line }] };
    // 3(0) + 1 < 7: a number tried in the question.
    if (comparisonsIn(line).every((c) => freeSymbols(c.lhs).size + freeSymbols(c.rhs).size === 0 && isTrueAt(c, variable, 0))) {
      out.push({ status: "ok", aside: true });
      continue;
    }
    const set = spansOf(line, variable);
    if (!set) {
      out.push({ status: "unchecked", message: TRUSTED });
      continue;
    }
    if (sameSpans(set, target)) {
      const final = isAnswer(line, variable, set);
      out.push({ status: "ok", final });
      solution = final ? set : undefined;
    } else if (sameSpans(set, last.set) || pieces.some((p) => p.set && sameSpans(p.set, set))) {
      out.push({ status: "ok" });
    } else {
      // A piece is compared with the line it most likely came from: the last one written, or its own beginning.
      const from = pieces.length && comparisonsIn(line).length === 1 && comparisonsIn(last.line).length > 1 ? (nearest(pieces.map((p) => p.line), line, variable) ?? last.line) : last.line;
      const slip = inequalitySlip(from, line, variable, { before: spansOf(from, variable) ?? target, after: set });
      const name = last.index < 0 ? "the question" : `line ${last.index + 1}`;
      return { lines: [...out, { status: "wrong", slip, message: `Line ${i + 1} doesn't follow from ${name}. ${slip.detail}` }] };
    }
    last = { line, set, index: i };
  }
  return { lines: out, solution };
}

/** The piece whose slip can be named: the one with the same end, else the first. */
function nearest(pieces: Inequality[], line: Inequality, variable: string): Inequality | null {
  const end = endsOf(spansOf(line, variable) ?? [])[0];
  return pieces.find((p) => endsOf(spansOf(p, variable) ?? []).some((e) => end !== undefined && sameNumber(Math.abs(e), Math.abs(end), 1e-6))) ?? pieces[0] ?? null;
}

/** An equation beside an inequality: a sum, or the numbers where the two sides are equal, which a quadratic needs. */
function besideTheLine(latex: string, variable: string, target: readonly Span[], start: Inequality): LineCheck {
  const line = readLine(latex);
  if (line.kind === "unreadable") return { status: "unreadable", message: line.reason };
  if (line.kind !== "equations") return { status: "unreadable", message: KEEP_SIGN };
  if (line.equations.every((e) => freeSymbols(e.lhs).size + freeSymbols(e.rhs).size === 0 && satisfies(e, variable, 0))) return { status: "ok", aside: true };
  const ends = endsOf(target);
  const roots = solutionSet(line.equations, variable);
  const critical = ends.length === 2 && comparisonsIn(start).length === 1 && roots.kind === "finite" && roots.roots.length === 2 && roots.roots.every((r) => ends.some((e) => sameNumber(e, r, 1e-6)));
  return critical ? { status: "ok", aside: true } : { status: "unreadable", message: KEEP_SIGN };
}
