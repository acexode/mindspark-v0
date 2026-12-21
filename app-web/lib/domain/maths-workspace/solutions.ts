import { solveWithEngine } from "./engine";
import { evaluate, freeSymbols, sameNumber, seededPoints } from "./evaluate";
import type { Equation } from "./line";

/**
 * The real solutions of one or more equations in one unknown.
 * - finite: the roots, sorted, each checked by putting it back into its equation;
 * - all: true for every number we tried (an identity such as 2(x + 1) = 2x + 2);
 * - unknown: we could not tell, so the line is not judged.
 */
export type SolutionSet = { kind: "finite"; roots: number[] } | { kind: "all" } | { kind: "unknown" };

const SCAN_FROM = -60;
const SCAN_TO = 60;
const SCAN_STEP = 0.05;

export function residual(equation: Equation, variable: string, x: number): number {
  return evaluate(equation.lhs, { [variable]: x }) - evaluate(equation.rhs, { [variable]: x });
}

/** Close enough to zero, judged against the size of the two sides at that point. */
export function satisfies(equation: Equation, variable: string, x: number): boolean {
  const l = evaluate(equation.lhs, { [variable]: x });
  const r = evaluate(equation.rhs, { [variable]: x });
  if (!Number.isFinite(l) || !Number.isFinite(r)) return false;
  return Math.abs(l - r) <= 1e-7 * Math.max(1, Math.abs(l), Math.abs(r));
}

function isIdentity(equation: Equation, variable: string): boolean {
  const points = seededPoints(9, 11);
  let defined = 0;
  for (const x of points) {
    const l = evaluate(equation.lhs, { [variable]: x });
    const r = evaluate(equation.rhs, { [variable]: x });
    if (!Number.isFinite(l) || !Number.isFinite(r)) continue;
    defined += 1;
    if (!sameNumber(l, r, 1e-9)) return false;
  }
  return defined >= 5;
}

/** Roots where the difference changes sign on a fine grid, refined by halving; poles are rejected by the final check. */
function scanRoots(equation: Equation, variable: string): number[] {
  const roots: number[] = [];
  const f = (x: number) => residual(equation, variable, x);
  let x0 = SCAN_FROM;
  let f0 = f(x0);
  for (let x1 = SCAN_FROM + SCAN_STEP; x1 <= SCAN_TO + 1e-9; x1 += SCAN_STEP) {
    const f1 = f(x1);
    if (f0 === 0) roots.push(x0);
    else if (Number.isFinite(f0) && Number.isFinite(f1) && f0 * f1 < 0) {
      let [a, b, fa] = [x0, x1, f0];
      for (let i = 0; i < 60; i++) {
        const m = (a + b) / 2;
        const fm = f(m);
        if (!Number.isFinite(fm)) break;
        if (fa * fm <= 0) b = m;
        else [a, fa] = [m, fm];
      }
      roots.push((a + b) / 2);
    }
    [x0, f0] = [x1, f1];
  }
  return roots;
}

function engineRoots(equation: Equation, variable: string): number[] | null {
  const found = solveWithEngine(equation.lhs, equation.rhs, variable);
  if (!found) return null;
  return found.map((root) => evaluate(root)).filter((x) => Number.isFinite(x));
}

function dedupe(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.filter((x, i) => i === 0 || !sameNumber(x, sorted[i - 1]!, 1e-6));
}

/** Snap 2.9999999997 to 3 and 0.33333333 to 1/3's own float, so sets compare cleanly. */
function tidy(x: number): number {
  const rounded = Math.round(x * 1e9) / 1e9;
  return Math.abs(rounded) < 1e-12 ? 0 : rounded;
}

export function solveOne(equation: Equation, variable: string): SolutionSet {
  const lhsFree = freeSymbols(equation.lhs);
  const rhsFree = freeSymbols(equation.rhs);
  const others = [...lhsFree, ...rhsFree].filter((s) => s !== variable);
  if (others.length > 0) return { kind: "unknown" };
  if (!lhsFree.has(variable) && !rhsFree.has(variable)) {
    return satisfies(equation, variable, 0) ? { kind: "all" } : { kind: "finite", roots: [] };
  }
  if (isIdentity(equation, variable)) return { kind: "all" };

  const fromEngine = engineRoots(equation, variable);
  const fromScan = scanRoots(equation, variable);
  const candidates = [...(fromEngine ?? []), ...fromScan].filter((x) => satisfies(equation, variable, x) || nearlySatisfies(equation, variable, x));
  const roots = dedupe(candidates.map(tidy));
  if (roots.length === 0 && fromEngine === null) return { kind: "unknown" };
  return { kind: "finite", roots };
}

/** Bisection stops at float precision, where a steep curve can still be a little off zero. */
function nearlySatisfies(equation: Equation, variable: string, x: number): boolean {
  const h = 1e-7 * Math.max(1, Math.abs(x));
  const a = residual(equation, variable, x - h);
  const b = residual(equation, variable, x + h);
  return Number.isFinite(a) && Number.isFinite(b) && a * b <= 0 && Math.abs(residual(equation, variable, x)) < 1e-4;
}

export function solutionSet(equations: readonly Equation[], variable: string): SolutionSet {
  const roots: number[] = [];
  for (const equation of equations) {
    const one = solveOne(equation, variable);
    if (one.kind !== "finite") return one;
    roots.push(...one.roots);
  }
  return { kind: "finite", roots: dedupe(roots) };
}

export function sameSet(a: SolutionSet, b: SolutionSet): boolean {
  if (a.kind === "unknown" || b.kind === "unknown") return false;
  if (a.kind === "all" || b.kind === "all") return a.kind === b.kind;
  return a.roots.length === b.roots.length && a.roots.every((x, i) => sameNumber(x, b.roots[i]!, 1e-6));
}

/** Roots of `a` that are not in `b`. */
export function missingFrom(a: readonly number[], b: readonly number[]): number[] {
  return a.filter((x) => !b.some((y) => sameNumber(x, y, 1e-6)));
}
