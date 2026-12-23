import { classifyEquationStep, plainNumber, type Slip } from "./classify";
import { evaluate, freeSymbols, sameNumber } from "./evaluate";
import type { Equation } from "./line";
import { solutionSet } from "./solutions";
import { asLinear, holds, type LinearEquation, type LinearSystem } from "./system";

/** Names the likely slip in a line that does not hold for a pair of equations, by comparing it with every line so far. */
const slip = (kind: Slip["kind"], detail: string, misconceptionId?: string): Slip => ({ kind, detail, ...(misconceptionId ? { misconceptionId } : {}) });
export const sameLinear = (p: LinearEquation, q: LinearEquation) => sameNumber(p.a, q.a) && sameNumber(p.b, q.b) && sameNumber(p.c, q.c);
const entries = ["a", "b", "c"] as const;

/** p = k·q for some k that is not 0. */
function multipleOf(p: LinearEquation, q: LinearEquation): boolean {
  const at = entries.find((e) => Math.abs(q[e]) > 1e-9);
  if (!at || Math.abs(p[at]) < 1e-9) return false;
  const k = p[at] / q[at];
  return sameLinear(p, { a: q.a * k, b: q.b * k, c: q.c * k });
}

/** Names the slip in a linear line from the equations it could have come from. */
function linearSlip(next: LinearEquation, known: readonly LinearEquation[], letters: readonly [string, string]): Slip | null {
  const name = { a: `the $${letters[0]}$ term`, b: `the $${letters[1]}$ term`, c: "the number on its own" };
  for (const p of known) {
    for (const e of entries) {
      // All but one part multiplied: 2x + y = 7 doubled as 4x + 2y = 7.
      const others = entries.filter((x) => x !== e && Math.abs(p[x]) > 1e-9);
      const k = others.length === 2 ? next[others[0]!] / p[others[0]!] : 1;
      if (Math.abs(p[e]) > 1e-9 && Math.abs(k) > 1e-9 && !sameNumber(k, 1) && !sameNumber(k, -1) && sameNumber(next[others[1]!], k * p[others[1]!]) && sameNumber(next[e], p[e])) {
        return slip("one-side-only", `The equation was multiplied by ${plainNumber(k)}, but ${name[e]} was not. Multiply every term on both sides.`);
      }
    }
    for (const e of entries) {
      if (Math.abs(p[e]) > 1e-9 && multipleOf(next, { ...p, [e]: -p[e] })) {
        return slip("sign-moved", `Check the sign of ${name[e]}: moving a term across = changes its sign.`, "sec.mathematics.mc.sign-not-changed-when-moving-terms");
      }
    }
  }
  for (let i = 0; i < known.length; i++) {
    for (let j = 0; j < known.length; j++) {
      if (i === j) continue;
      const [p, q] = [known[i]!, known[j]!];
      for (const s of [1, -1]) {
        for (const e of entries) {
          if (Math.abs(q[e]) < 1e-9) continue;
          const slipped = { a: p.a + s * q.a, b: p.b + s * q.b, c: p.c + s * q.c, [e]: p[e] - s * q[e] } as LinearEquation;
          if (!sameLinear(next, slipped)) continue;
          return s === 1
            ? slip("unequal-operation", `You added the equations, but took away ${name[e]}. Add every term, on both sides.`)
            : slip("unequal-operation", `You took one equation from the other, but ${name[e]} was added. Take away every term, sign and all: taking away a negative makes it positive.`);
        }
      }
    }
  }
  const sameLetters = known.some((p) => multipleOf({ ...next, c: 0 }, { ...p, c: 0 }));
  const combined = known.some((p, i) => known.some((q, j) => i !== j && [1, -1].some((s) => sameNumber(next.a, p.a + s * q.a) && sameNumber(next.b, p.b + s * q.b))));
  if (sameLetters || combined) return slip("arithmetic", "The letters are right, but the number is off. Check the arithmetic.");
  return null;
}

/** x = 2, y = 3 that fits one of the equations and not the other: worth saying, and it gives nothing away. */
function pairSlip(equations: readonly Equation[], system: LinearSystem): Slip | null {
  const values: Record<string, number> = {};
  for (const e of equations) if (typeof e.lhs === "string" && freeSymbols(e.rhs).size === 0) values[e.lhs] = evaluate(e.rhs);
  if (!system.letters.every((l) => Number.isFinite(values[l]))) return null;
  const fits = system.equations.map((e) => holds(e, values) === true);
  const which = fits[0] ? "These values fit the first equation but not the second." : fits[1] ? "These values fit the second equation but not the first." : "These values don't fit either equation.";
  return slip("gained-solution", `${which} Put them back into both to see.`);
}

export function nameSlip(equations: readonly Equation[], bad: Equation, system: LinearSystem, known: readonly LinearEquation[], before: readonly Equation[]): Slip {
  const pair = equations.length > 1 ? pairSlip(equations, system) : null;
  if (pair) return pair;
  // Both this line and the one before in the same one letter: the single-equation checker knows those slips well.
  const letters = [...new Set([...freeSymbols(bad.lhs), ...freeSymbols(bad.rhs)])];
  const prev = before.length === 1 ? before[0]! : null;
  const prevLetters = prev ? [...new Set([...freeSymbols(prev.lhs), ...freeSymbols(prev.rhs)])] : [];
  if (prev && letters.length === 1 && prevLetters.length === 1 && letters[0] === prevLetters[0]) {
    const found = classifyEquationStep(prev, bad, letters[0]!, { prev: solutionSet([prev], letters[0]!), next: solutionSet([bad], letters[0]!) });
    if (found.kind !== "unknown") return found;
  }
  const linear = asLinear(bad, system.letters);
  const named = linear ? linearSlip(linear, known, system.letters) : null;
  if (named) return named;
  return slip("unknown", "Check this step again: which equations did you use, and did you do the same to both sides?");
}
