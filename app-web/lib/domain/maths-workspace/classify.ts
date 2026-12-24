import { toLatex, type MathJson } from "./engine";
import { evaluate, sameNumber } from "./evaluate";
import type { Equation } from "./line";
import { missingFrom, type SolutionSet } from "./solutions";
import {
  bracketSignSlips,
  dependsOn,
  fractionCancelSlips,
  logSumSlips,
  fnOf,
  hasBrackets,
  headOf,
  minus,
  offByConstant,
  offset,
  ratio,
  same,
  squareOfSumSlip,
  termsOf,
  unwrap,
  type Fn,
} from "./terms";

/**
 * Names the likely slip between two lines that are not equivalent. Every kind has a plain sentence for the student
 * (`detail`, may hold LaTeX between $ signs) and, where the catalogue has one, the misconception it points to.
 * The detail never states a solution the student has not found.
 */
export type SlipKind =
  | "sign-moved"
  | "dropped-term"
  | "one-side-only"
  | "unequal-operation"
  | "wrong-inverse"
  | "bracket-sign"
  | "square-of-sum"
  | "fraction-cancel"
  | "log-of-sum"
  | "lost-factor"
  | "expansion"
  | "divided-by-variable"
  | "lost-negative-root"
  | "lost-solution"
  | "gained-solution"
  | "arithmetic"
  | "sign-flip"
  | "index-law"
  | "sign-not-turned"
  | "sign-turned-needlessly"
  | "sides-swapped"
  | "end-changed"
  | "multiplied-by-letter"
  | "wrong-part"
  | "unknown";

export interface Slip {
  kind: SlipKind;
  detail: string;
  misconceptionId?: string;
}

const MC = "sec.mathematics.mc.";
export const SLIP_MISCONCEPTIONS: Partial<Record<SlipKind, string>> = {
  "sign-moved": `${MC}sign-not-changed-when-moving-terms`,
  "bracket-sign": `${MC}negative-sign-dropped`,
  "sign-flip": `${MC}negative-sign-dropped`,
  "square-of-sum": `${MC}square-of-sum-as-sum-of-squares`,
  "wrong-inverse": `${MC}wrong-inverse-operation-when-rearranging`,
  "fraction-cancel": `${MC}cancelling-terms-not-factors`,
  "index-law": `${MC}index-laws-misapplied`,
  "sign-not-turned": `${MC}inequality-sign-not-reversed-for-negative`,
  "sides-swapped": `${MC}inequality-sign-not-reversed-for-negative`,
  "sign-turned-needlessly": `${MC}inequality-sign-reversed-needlessly`,
  "log-of-sum": `${MC}log-laws-applied-to-the-numbers`,
};

const slip = (kind: SlipKind, detail: string): Slip => ({ kind, detail, misconceptionId: SLIP_MISCONCEPTIONS[kind] });

const tex = (json: MathJson): string => `$${toLatex(json)}$`;

/** A tidy number for a sentence: 3, −2, 1/2. */
export function plainNumber(k: number): string {
  // Worked out from the values at a few points, so −3 can arrive as −2.9999999999999996.
  if (sameNumber(k, Math.round(k))) return String(Math.round(k)).replace("-", "−");
  for (let d = 2; d <= 12; d++) if (sameNumber(k * d, Math.round(k * d))) return `${Math.round(k * d)}/${d}`.replace("-", "−");
  return String(Math.round(k * 1000) / 1000);
}

function sideSlip(before: MathJson, after: MathJson, side: "left" | "right", other: "left" | "right", variable: string): Slip {
  const f = fnOf(before, variable);
  const g = fnOf(after, variable);
  // The specific slips first: each is an exact match with one known wrong move.
  for (const { bracket, slipped } of bracketSignSlips(before)) {
    if (same(g, fnOf(slipped, variable))) {
      return slip("bracket-sign", `Check the signs when you multiply out ${tex(bracket)}: the minus multiplies every term inside the bracket.`);
    }
  }
  const squared = squareOfSumSlip(before);
  if (squared && same(g, fnOf(squared, variable))) {
    return slip("square-of-sum", "A squared bracket is not the squares of its terms: $(a+b)^2 = a^2 + 2ab + b^2$.");
  }
  const cancelled = fractionCancelSlips(before).find((c) => same(g, fnOf(c.slipped, variable)));
  if (cancelled) return slip("fraction-cancel", cancelText(cancelled.fraction));
  if (logSumSlips(before).some((l) => same(g, fnOf(l, variable)))) return slip("log-of-sum", LOG_TEXT);
  const terms = termsOf(before);
  if (terms.length > 1) {
    for (const term of terms) {
      if (same(g, minus(f, fnOf(term, variable)))) return slip("dropped-term", `${tex(term)} seems to have gone missing from the ${side} side.`);
    }
  }
  const k = ratio(g, f);
  if (k !== null && !sameNumber(k, 1)) {
    const how = Math.abs(k) >= 1 ? `multiplied by ${plainNumber(k)}` : `divided by ${plainNumber(1 / k)}`;
    return slip("one-side-only", `The ${side} side was ${how}, but the ${other} side was not. Do the same to both sides.`);
  }
  const c = offset(g, f);
  if (c !== null && Math.abs(c) > 1e-9) {
    const how = c > 0 ? `${plainNumber(c)} was added to` : `${plainNumber(-c)} was taken from`;
    return slip("one-side-only", `${how[0]!.toUpperCase()}${how.slice(1)} the ${side} side only. Do the same to both sides.`);
  }
  if (hasBrackets(before)) return slip("expansion", `Check how you multiplied out the brackets on the ${side} side.`);
  return slip("arithmetic", `The ${side} side doesn't simplify to that. Check your working on that side.`);
}

export const LOG_TEXT = "The log laws work on products and quotients, not sums: $\\log a + \\log b = \\log(ab)$, and $\\log(a+b)$ does not split.";

export function cancelText(fraction: MathJson): string {
  const [, , bottom] = fraction as [string, MathJson, MathJson];
  return `In ${tex(fraction)} you can only cancel a factor of the whole top and the whole bottom. Divide every term on top by ${tex(bottom)}, or none.`;
}

/** 2x = 6 → x = 6 − 2, or x + 3 = 7 → x = 7 ÷ 3: the right letter, the wrong undoing. */
function wrongInverse(prev: Equation, next: Equation, variable: string): Slip | null {
  if (next.lhs !== variable || dependsOn(next.rhs, variable) || dependsOn(prev.rhs, variable)) return null;
  const value = evaluate(next.rhs);
  const r = evaluate(prev.rhs);
  const lhs = unwrap(prev.lhs);
  const h = headOf(lhs);
  const p = Array.isArray(lhs) ? lhs.slice(1) : [];
  if ((h === "Multiply" || h === "InvisibleOperator") && p.length === 2 && p[1] === variable && !dependsOn(p[0]!, variable)) {
    const a = evaluate(p[0]!);
    if (sameNumber(value, r - a) || sameNumber(value, r + a) || sameNumber(value, r * a)) {
      return slip("wrong-inverse", `${tex(lhs)} means ${plainNumber(a)} times ${variable}, so undo it by dividing both sides by ${plainNumber(a)}.`);
    }
  }
  if (h === "Divide" && p.length === 2 && p[0] === variable && !dependsOn(p[1]!, variable)) {
    const d = evaluate(p[1]!);
    if (sameNumber(value, r / d) || sameNumber(value, r - d) || sameNumber(value, r + d)) {
      return slip("wrong-inverse", `${tex(lhs)} means ${variable} divided by ${plainNumber(d)}, so undo it by multiplying both sides by ${plainNumber(d)}.`);
    }
  }
  if ((h === "Add" || h === "Subtract") && p.length === 2 && p[0] === variable && !dependsOn(p[1]!, variable)) {
    const c = h === "Add" ? evaluate(p[1]!) : -evaluate(p[1]!);
    if (sameNumber(value, r / c) || sameNumber(value, r * c) || sameNumber(value, r + c)) {
      return slip("wrong-inverse", `To undo ${c > 0 ? "adding" : "taking away"} ${plainNumber(Math.abs(c))}, ${c > 0 ? "take it away from" : "add it to"} both sides.`);
    }
  }
  return null;
}

function setSlip(prev: Equation, prevSet: SolutionSet, nextSet: SolutionSet, F1: Fn, F2: Fn, variable: string): Slip | null {
  if (prevSet.kind !== "finite" || nextSet.kind !== "finite") return null;
  const lost = missingFrom(prevSet.roots, nextSet.roots);
  const gained = missingFrom(nextSet.roots, prevSet.roots);
  if (lost.length > 0 && gained.length === 0) {
    const squareAlone = [[prev.lhs, prev.rhs], [prev.rhs, prev.lhs]].some(
      ([side, rest]) => headOf(side!) === "Power" && evaluate((side as MathJson[])[2]!) === 2 && !dependsOn(rest!, variable),
    );
    if (squareAlone && nextSet.roots.length * 2 === prevSet.roots.length) {
      return slip("lost-negative-root", "Taking a square root gives two answers, one positive and one negative ($\\pm$). You kept only one.");
    }
    const bothSides = dependsOn(prev.lhs, variable) && dependsOn(prev.rhs, variable);
    for (const r of bothSides ? lost : []) {
      const factor: MathJson = r === 0 ? variable : ["Add", variable, -r];
      if (ratio(F1, (x) => F2(x) * (x - r)) !== null) {
        return slip(
          "divided-by-variable",
          `Dividing both sides by ${tex(factor)} loses the solution where ${tex(factor)} is 0. Take it out as a common factor instead.`,
        );
      }
    }
    const productIsZero = [[prev.lhs, prev.rhs], [prev.rhs, prev.lhs]].some(([side, rest]) => headOf(side!) === "Multiply" && evaluate(rest!) === 0);
    if (productIsZero) return slip("lost-solution", "When a product is 0, any one of its factors can be 0, so set each factor equal to 0.");
    return slip("lost-solution", "This line has fewer solutions than the line before: one has been lost.");
  }
  if (gained.length > 0 && lost.length === 0) {
    return slip("gained-solution", "This line has a solution that doesn't fit the line before. Check what you multiplied or squared.");
  }
  return null;
}

export function classifyEquationStep(
  prev: Equation,
  next: Equation,
  variable: string,
  sets: { prev: SolutionSet; next: SolutionSet },
): Slip {
  // Structure as the student wrote it (brackets kept); values are the same either way.
  prev = { lhs: prev.raw?.lhs ?? prev.lhs, rhs: prev.raw?.rhs ?? prev.rhs };
  next = { lhs: next.raw?.lhs ?? next.lhs, rhs: next.raw?.rhs ?? next.rhs };
  const [L1, R1, L2, R2] = [prev.lhs, prev.rhs, next.lhs, next.rhs].map((side) => fnOf(side, variable)) as [Fn, Fn, Fn, Fn];
  const F1 = minus(L1, R1);
  const F2 = minus(L2, R2);

  const bySet = setSlip(prev, sets.prev, sets.next, F1, F2, variable);
  if (bySet && bySet.kind !== "lost-solution" && bySet.kind !== "gained-solution") return bySet;

  const inverse = wrongInverse(prev, next, variable);
  if (inverse) return inverse;

  // One side kept as it was (or the sides swapped): the slip is on the other side.
  if (same(L2, L1)) return sideSlip(prev.rhs, next.rhs, "right", "left", variable);
  if (same(R2, R1)) return sideSlip(prev.lhs, next.lhs, "left", "right", variable);
  if (same(L2, R1)) return sideSlip(prev.lhs, next.rhs, "left", "right", variable);
  if (same(R2, L1)) return sideSlip(prev.rhs, next.lhs, "right", "left", variable);

  const signed: Array<{ term: MathJson; f: Fn }> = [
    ...termsOf(prev.lhs).map((term) => ({ term, f: fnOf(term, variable) })),
    ...termsOf(prev.rhs).map((term) => ({ term, f: (x: number) => -fnOf(term, variable)(x) })),
  ];
  for (const { term, f } of signed) {
    if (ratio(F2, (x) => F1(x) - 2 * f(x)) !== null) {
      return slip("sign-moved", `Check the sign of ${tex(term)} when you moved it to the other side: moving a term across = changes its sign.`);
    }
  }
  for (const { term, f } of signed) {
    if (ratio(F2, (x) => F1(x) - f(x)) !== null) return slip("dropped-term", `${tex(term)} seems to have gone missing between these lines.`);
  }

  const kl = ratio(L2, L1);
  const kr = ratio(R2, R1);
  if (kl !== null && kr !== null && !sameNumber(kl, kr)) {
    return slip("unequal-operation", `The left side was multiplied by ${plainNumber(kl)} and the right side by ${plainNumber(kr)}. Do the same to both sides.`);
  }
  const cl = offset(L2, L1);
  const cr = offset(R2, R1);
  if (cl !== null && cr !== null && !sameNumber(cl, cr)) {
    return slip("unequal-operation", "Both sides changed by different amounts. Whatever you add or take away, do it to both sides.");
  }
  if (bySet) return bySet;
  if (offByConstant(F2, F1)) return slip("arithmetic", "The letters are right, but one of the numbers is off. Check the arithmetic.");
  return slip("unknown", "Check this step again, one change at a time.");
}

/** For "evaluate" problems: the new value differs from the one before. */
export function classifyValueStep(prev: MathJson, expected: number, got: number): Slip {
  if (sameNumber(got, -expected)) return slip("sign-flip", "The size is right but the sign is not. Check each minus sign.");
  const squared = squareOfSumSlip(prev);
  if (squared && sameNumber(evaluate(squared), got)) {
    return slip("square-of-sum", "A squared bracket is not the squares of its terms: $(a+b)^2 = a^2 + 2ab + b^2$.");
  }
  const cancelled = fractionCancelSlips(prev).find((c) => sameNumber(evaluate(c.slipped), got));
  if (cancelled) return slip("fraction-cancel", cancelText(cancelled.fraction));
  if (logSumSlips(prev).some((l) => sameNumber(evaluate(l), got))) return slip("log-of-sum", LOG_TEXT);
  if (/"(Power|Root)"/.test(JSON.stringify(prev))) {
    return slip("index-law", "Check the index law you used. For example $a^{\\frac{m}{n}}$ is the $n$th root of $a$, raised to the power $m$.");
  }
  return slip("arithmetic", "This doesn't come to the same value as the line before. Check the arithmetic.");
}
