import type { SlipKind } from "./classify";
import type { WorkCheck } from "./check";
import { parseLatex, type MathJson } from "./engine";
import { evaluate } from "./evaluate";
import { inequalityHint } from "./inequality-question";
import { readLine, type Equation } from "./line";
import { polynomialDegree } from "./polynomial";
import { dependsOn, hasBrackets, hasRadicalIn, headOf, nodes } from "./terms";
import type { WorkspaceProblem } from "./problems";
import { rewriteHint } from "./rewrite";
import { systemHint } from "./system";

/**
 * The hint that works with no model: one nudge, chosen by code from the slip found or, when nothing is wrong, from
 * the shape of the latest line. Never the next line itself, and never a solution.
 */
/** For a wrong factorisation the way to find the slip is to multiply back, not to multiply out. */
const FACTORISE_CHECK = "Multiply your bracket back out, one term at a time, and compare it with the line before. The term that comes out different shows you where the slip is.";

const SLIP_HINTS: Record<SlipKind, string> = {
  "sign-moved": "Moving a term across = is the same as taking it away from both sides (or adding it to both), so its sign changes. Fix that one term and keep the rest.",
  "dropped-term": "Copy every term into the new line, even the ones you are not working on yet.",
  "one-side-only": "An equation is a balance: whatever you do to one side, do exactly the same to the other.",
  "unequal-operation": "An equation is a balance: whatever you do to one side, do exactly the same to the other.",
  "wrong-inverse": "Undo each operation with its opposite: adding with taking away, multiplying with dividing.",
  "bracket-sign": "Multiply the number in front by each term inside the bracket, sign and all: $-3 \\times -2 = +6$.",
  "square-of-sum": "Write the square as two brackets, $(a+b)(a+b)$, and multiply out all four products.",
  "fraction-cancel": "Split the fraction into one fraction per term on top, for example $\\frac{a+b}{c} = \\frac{a}{c} + \\frac{b}{c}$, then simplify each one.",
  "log-of-sum": "Work the sum inside the log out first. Only a product or a quotient inside a log splits into separate logs.",
  "lost-factor": "Changing an expression must not change its value. If you divide something out, write it in front of the bracket.",
  expansion: "Multiply the term in front by every term inside the bracket, one at a time.",
  "divided-by-variable": "Bring every term to one side so it equals 0, take the common factor out, then set each factor equal to 0.",
  "lost-negative-root": "Write $\\pm$ when you take the square root, then split it into two equations.",
  "lost-solution": "Keep every solution on one line, for example $x = \\ldots$ or $x = \\ldots$.",
  "gained-solution": "Put each answer back into the question and see which ones make both sides equal.",
  arithmetic: "The letters are fine. Redo the arithmetic with the numbers only.",
  "sign-flip": "Go through the line one minus sign at a time.",
  "index-law": "Use one law at a time: $a^{\\frac{m}{n}}$ is the $n$th root of $a$, raised to the power $m$, and $a^{-n} = \\frac{1}{a^n}$.",
  "sign-not-turned": "Try a number. $2 < 3$ is true, but multiply both by $-1$ and it is $-2$ and $-3$: now the first is the bigger one. That is why the sign turns round.",
  "sign-turned-needlessly": "The sign turns round for one reason only: multiplying or dividing both sides by a negative number. Look at what you did in this step.",
  "sides-swapped": "Read the line before aloud from right to left. If 3 is greater than $x$, then $x$ is less than 3.",
  "end-changed": "Whether the end number counts is settled by the question. No step of the working changes it.",
  "multiplied-by-letter": "You do not know whether the letter is positive, so you cannot tell which way the sign should point. A square is never negative, so multiplying by the square is safe.",
  "wrong-part": "Draw a number line and mark the end numbers on it. Then test one easy number from each part in the line before.",
  unknown: "Compare the two lines term by term to find exactly what changed.",
};

/** 2^x = 8: the unknown is in an index. */
function unknownInIndex(json: MathJson, variable: string): boolean {
  for (const { node } of nodes(json)) {
    if (headOf(node) === "Power" && dependsOn((node as MathJson[])[2]!, variable)) return true;
  }
  return false;
}

const isZero = (json: MathJson) => !Array.isArray(json) && evaluate(json) === 0;

/** x² + bx + c with a = 1: the two numbers to look for. Only for whole-number coefficients. */
function factorHint(equation: Equation, variable: string): string {
  const f = (x: number) => evaluate(equation.lhs, { [variable]: x }) - evaluate(equation.rhs, { [variable]: x });
  const c = f(0);
  const a = (f(1) + f(-1)) / 2 - c;
  const b = (f(1) - f(-1)) / 2;
  const whole = [a, b, c].every((n) => Number.isInteger(Math.round(n * 1e9) / 1e9));
  if (!whole) return "Factorise the side that is not 0, or use the formula $x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$.";
  const [A, B, C] = [a, b, c].map((n) => Math.round(n));
  if (A === 1) return `Factorise: look for two numbers that multiply to give $${C}$ and add to give $${B}$.`;
  return `Factorise: look for two numbers that multiply to give $${A * C!}$ (that is $a \\times c$) and add to give $${B}$. Or use the quadratic formula with $a = ${A}$, $b = ${B}$, $c = ${C}$.`;
}

function solveNextStep(equation: Equation, variable: string): string {
  const { lhs, rhs } = equation;
  if (hasRadicalIn(lhs, variable) || hasRadicalIn(rhs, variable)) {
    return "Get the square root on its own on one side, then square both sides. Check your answers in the question at the end.";
  }
  if (/"Log"|"Ln"|"Lg"/.test(JSON.stringify([lhs, rhs]))) {
    return "Combine the logs into one, then use the meaning of a log: $\\log_a b = c$ means $a^c = b$.";
  }
  const degree = Math.max(polynomialDegree(lhs, variable) ?? -1, polynomialDegree(rhs, variable) ?? -1);
  if (polynomialDegree(lhs, variable) === null || polynomialDegree(rhs, variable) === null) {
    if (unknownInIndex(lhs, variable) || unknownInIndex(rhs, variable)) return "Write both sides as powers of the same number, then the indices must be equal.";
    if (/"Divide"|"Rational"/.test(JSON.stringify([lhs, rhs]))) return "Multiply both sides by the denominator to clear the fraction.";
    return "Undo one operation at a time, doing the same to both sides.";
  }
  if (degree >= 2) {
    const [side, other] = isZero(rhs) ? [lhs, rhs] : [rhs, lhs];
    if (!isZero(other)) {
      const squareAlone = [lhs, rhs].some((s) => headOf(s) === "Power") && [lhs, rhs].some((s) => !dependsOn(s, variable));
      return squareAlone
        ? "Take the square root of both sides, and remember the $\\pm$."
        : "Move every term to one side so that the equation equals 0.";
    }
    if (headOf(side) === "Multiply" || headOf(side) === "InvisibleOperator") return "A product is 0 only when one of its factors is 0. Set each factor equal to 0.";
    return factorHint(equation, variable);
  }
  if (dependsOn(lhs, variable) && dependsOn(rhs, variable)) {
    return "Collect the terms with the letter on one side and the numbers on the other. A term changes sign when it crosses =.";
  }
  const withLetter = dependsOn(lhs, variable) ? lhs : rhs;
  if (hasBrackets(withLetter)) {
    return "Multiply out the bracket first, or divide both sides by the number in front of it.";
  }
  if (headOf(withLetter) === "Add" || headOf(withLetter) === "Subtract") return "Undo the number added or taken away first, by doing the opposite to both sides.";
  return "Divide both sides by the number in front of the letter (or multiply, if the letter is divided).";
}

function evaluateNextStep(json: MathJson): string {
  const text = JSON.stringify(json);
  if (/"(Sin|Cos|Tan)"/.test(text)) return "Find the reference angle and the quadrant, then decide the sign. Use the exact values for 30°, 45° and 60°.";
  if (text.includes('"Log"')) return "Ask \"the base to what power gives this number?\". Log laws let you combine logs first: add for multiply, subtract for divide.";
  if (/"Power",[^\]]*\["Rational"|"Root"/.test(text)) return "For $a^{\\frac{m}{n}}$, take the $n$th root of $a$ first, then raise the result to the power $m$.";
  if (/"Power",\d+,-\d/.test(text) || /"Divide",1,\["Power"/.test(text)) return "A negative index means one over: $a^{-n} = \\frac{1}{a^n}$.";
  if (/"Divide",\[[^\]]*"Sqrt"/.test(text) || /"Divide",[^\]]*\["Add",[^\]]*"Sqrt"/.test(text)) return "Rationalise: multiply the top and the bottom by the conjugate of the bottom.";
  if (/"Power",\["Add"[^\]]*"Sqrt"/.test(text)) return "Multiply out the bracket term by term: $(a+b)^2 = a^2 + 2ab + b^2$.";
  if (text.includes('"Sqrt"')) return "Use $\\sqrt{a} \\times \\sqrt{b} = \\sqrt{ab}$, then take out any square factor.";
  if (/\["Power",10,/.test(text)) return "Multiply (or divide) the numbers in front, then add (or take away) the powers of ten.";
  if (text.includes('"Rational"') || text.includes('"Divide"')) return "Write the fractions over a common denominator first. To divide by a fraction, multiply by its reciprocal.";
  return "Work out one part at a time, writing each step on a new line.";
}

/** What the student is shown for a hint: the tutor's nudge or the quick hint, and which it was. */
export interface WorkspaceHint {
  source: "tutor" | "quick";
  text: string;
  /** The mistake behind the slip, in the catalogue's own student wording. */
  misconception?: { name: string; explanation: string };
  /** Why the quick hint was used when a tutor hint was possible (allowance used up). */
  notice?: string;
}

export interface QuickHint {
  text: string;
  /** The slip it answers, when the hint is about a wrong line. */
  slip?: SlipKind;
  misconceptionId?: string;
}

/** The latest line that was accepted, or the question. */
function latestGood(problem: WorkspaceProblem, lines: readonly string[], check: WorkCheck): string {
  for (let i = lines.length - 1; i >= 0; i--) {
    const status = check.lines[i]?.status;
    if (status === "ok" || status === "caution" || status === "unchecked") return lines[i]!;
  }
  return problem.start;
}

export function quickHint(problem: WorkspaceProblem, lines: readonly string[], check: WorkCheck): QuickHint {
  if (check.firstProblem !== null) {
    const bad = check.lines[check.firstProblem]!;
    if (bad.status === "unreadable") return { text: "Type the line again with the maths keyboard: fractions with the fraction key, powers with the $x^2$ key." };
    const kind = bad.slip?.kind ?? "unknown";
    if (kind === "expansion" && problem.goal === "factorise") return { text: FACTORISE_CHECK, slip: kind, misconceptionId: bad.slip?.misconceptionId };
    return { text: SLIP_HINTS[kind], slip: kind, misconceptionId: bad.slip?.misconceptionId };
  }
  if (check.solved) return { text: "You have finished. Check the answer in the question if you like, then submit it." };
  if (problem.kind === "system") return { text: systemHint(problem.start, lines) };
  const latest = latestGood(problem, lines, check);
  if (problem.kind === "inequality") return { text: inequalityHint(latest, problem.variable ?? "x") };
  if (problem.kind === "rewrite") return { text: rewriteHint(latest, problem.goal ?? "simplify") };
  if (problem.kind === "evaluate") {
    const json = parseLatex(latest.split("=").pop() ?? latest);
    return { text: json === null ? evaluateNextStep(0) : evaluateNextStep(json) };
  }
  const line = readLine(latest);
  if (line.kind !== "equations") return { text: "Undo one operation at a time, doing the same to both sides." };
  if (line.equations.length > 1) return { text: "Solve each equation on its own, and keep both answers on one line joined by \"or\"." };
  return { text: solveNextStep(line.equations[0]!, problem.variable ?? "x") };
}
