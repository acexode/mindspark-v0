import { classifyEquationStep, plainNumber, type Slip, type SlipKind, SLIP_MISCONCEPTIONS } from "./classify";
import { toLatex, type MathJson } from "./engine";
import { comparisonsIn, denominators, isLessSign, isStrictSign, type Comparison, type Inequality, spansOf } from "./inequality";
import { solutionSet } from "./solutions";
import { sameEnds, sameSpans, type Span } from "./spans";
import { fnOf, minus, ratio, same } from "./terms";

/** Names what went wrong between two lines of an inequality. The sign first, since that is what is new; then the algebra. */
const slip = (kind: SlipKind, detail: string): Slip => ({ kind, detail, misconceptionId: SLIP_MISCONCEPTIONS[kind] });

const whole = (c: Comparison, variable: string) => minus(fnOf(c.raw.lhs, variable), fnOf(c.raw.rhs, variable));

/** "divided both sides by −2", from how many times the old line the new one is. */
function whatWasDone(k: number): string {
  if (Math.abs(Math.abs(k) - 1) < 1e-9) return "changed the sign of every term";
  return Math.abs(k) < 1 ? `divided both sides by $${plainNumber(1 / k)}$` : `multiplied both sides by $${plainNumber(k)}$`;
}

function comparisonSlip(before: Comparison, after: Comparison, variable: string): Slip {
  const k = ratio(whole(after, variable), whole(before, variable));
  if (k !== null) {
    const sameWay = isLessSign(before.op) === isLessSign(after.op);
    const swapped = same(fnOf(after.raw.lhs, variable), fnOf(before.raw.rhs, variable)) && same(fnOf(after.raw.rhs, variable), fnOf(before.raw.lhs, variable));
    if (k < 0 && sameWay) {
      return swapped
        ? slip("sides-swapped", "You swapped the two sides, so the sign must turn round with them: $3 > x$ says the same as $x < 3$.")
        : slip("sign-not-turned", `You ${whatWasDone(k)}. Multiplying or dividing by a negative number turns the inequality sign round.`);
    }
    if (k > 0 && !sameWay) return slip("sign-turned-needlessly", "The sign turned round here, but nothing was multiplied or divided by a negative number. Adding or taking away never turns it.");
    if (isStrictSign(before.op) !== isStrictSign(after.op)) {
      return slip("end-changed", isStrictSign(before.op) ? "The line before has no \"or equal to\" in its sign, so this one should not have it either." : "The line before includes \"or equal to\". Keep the line under the sign.");
    }
  }
  const below = denominators(["List", before.raw.lhs, before.raw.rhs], variable);
  if (below.length > 0 && denominators(["List", after.raw.lhs, after.raw.rhs], variable).length < below.length) {
    return slip("multiplied-by-letter", `$${toLatex(below[0] as MathJson)}$ could be negative, and then the sign would turn round. Multiply both sides by its square instead, which is never negative.`);
  }
  const roots = (c: Comparison) => solutionSet([{ lhs: c.lhs, rhs: c.rhs }], variable);
  const found = classifyEquationStep(before, after, variable, { prev: roots(before), next: roots(after) });
  if (found.kind === "gained-solution" || found.kind === "lost-solution") return slip("unknown", "Check this step again, one change at a time.");
  return { ...found, detail: found.detail.replace("across = changes its sign", "to the other side changes its own sign") };
}

export function inequalitySlip(before: Inequality, after: Inequality, variable: string, sets: { before: Span[]; after: Span[] }): Slip {
  const [a, b] = [comparisonsIn(before), comparisonsIn(after)];
  if (a.length === b.length) {
    // The same comparison in the same place, up to the first that says something new.
    for (let i = 0; i < a.length; i += 1) {
      const [was, now] = [spansOf([[a[i]!]], variable), spansOf([[b[i]!]], variable)];
      if (was && now && !sameSpans(was, now)) return comparisonSlip(a[i]!, b[i]!, variable);
    }
    if (sets.after.length !== sets.before.length) return slip("wrong-part", "\"And\" means both must be true at once. \"Or\" means one of them is enough. Check which one joins these.");
  }
  if (sets.before.length > 0 && sameEnds(sets.before, sets.after)) {
    return slip("wrong-part", "The end numbers are right, but not the part of the number line. Try one number from each part in the line before, and keep the parts where it is true.");
  }
  if (a.length === 1 && b.length === 1) return comparisonSlip(a[0]!, b[0]!, variable);
  if (a.length === 1 && b.length === 2) return slip("unknown", "Find the numbers where the two sides are equal first. Those are the ends of the answer.");
  return slip("unknown", "Check this step again, one change at a time.");
}
