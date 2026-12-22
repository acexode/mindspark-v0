import type { LineCheck } from "./check";
import { cancelText, LOG_TEXT, plainNumber, SLIP_MISCONCEPTIONS, type Slip } from "./classify";
import { parseLatex, parseLatexRaw, toLatex, unicodeToLatex, type MathJson } from "./engine";
import { evaluate, freeSymbols } from "./evaluate";
import { readLine, type Line } from "./line";
import { equalExpressions, flatTerms, isFinished, multiple, type RewriteGoal } from "./rewrite-form";
import { bracketSignSlips, fractionCancelSlips, hasBrackets, headOf, logSumSlips, nodes, squareOfSumSlip } from "./terms";

/**
 * Simplify, expand and factorise: every line must equal the question for all values of the letters, and the work is
 * finished when the last line is in the form the question asked for (rewrite-form.ts).
 */
export type { RewriteGoal };

const TRUSTED = "I can't check this line, so it is taken on trust.";
const SIDE_WORK = "True, but it isn't equal to the question, so it is taken as working on the side.";

const asWritten = (line: Line & { kind: "expression" }): MathJson => line.raw?.[line.raw.length - 1] ?? line.parts[line.parts.length - 1]!;

function slip(kind: Slip["kind"], detail: string): Slip {
  return { kind, detail, misconceptionId: SLIP_MISCONCEPTIONS[kind] };
}

const sum = (terms: MathJson[]): MathJson => (terms.length === 0 ? 0 : terms.length === 1 ? terms[0]! : ["Add", ...terms]);
const is = (a: MathJson, b: MathJson) => equalExpressions(a, b) === true;

/** Names the slip between a line and the one after it, both as written. */
function nameSlip(prev: MathJson, next: MathJson, equation: boolean): Slip {
  if (equation && evaluate(next) === 0) return slip("unknown", "This is an expression, not an equation, so it isn't equal to 0. Just write it in its new form.");
  for (const { bracket, slipped } of bracketSignSlips(prev)) {
    if (is(next, slipped)) return slip("bracket-sign", `Check the signs when you multiply out $${toLatex(bracket)}$: the minus multiplies every term inside the bracket.`);
  }
  const squared = squareOfSumSlip(prev);
  if (squared && is(next, squared)) return slip("square-of-sum", "A squared bracket is not the squares of its terms: $(a+b)^2 = a^2 + 2ab + b^2$.");
  const cancelled = fractionCancelSlips(prev).find((c) => is(next, c.slipped));
  if (cancelled) return slip("fraction-cancel", cancelText(cancelled.fraction));
  if (logSumSlips(prev).some((l) => is(next, l))) return slip("log-of-sum", LOG_TEXT);
  if (indexSlips(prev).some((s) => is(next, s))) {
    return slip("index-law", "Check the index law you used: $x^m \\times x^n = x^{m+n}$, $x^m \\div x^n = x^{m-n}$ and $(x^m)^n = x^{mn}$.");
  }
  const terms = flatTerms(prev);
  if (terms.length > 1) {
    for (const [i, term] of terms.entries()) {
      const others = terms.filter((_, j) => j !== i);
      if (is(next, sum(others))) return slip("dropped-term", `$${toLatex(term)}$ seems to have gone missing.`);
      if (is(next, sum([...others, ["Negate", term]]))) return slip("sign-flip", `Check the sign of $${toLatex(term)}$. The rest is right.`);
    }
  }
  const k = multiple(next, prev);
  if (k !== null) {
    if (k === -1) return slip("sign-flip", "Every sign is the wrong way round. Check the minus you took out or multiplied by.");
    return slip(
      "lost-factor",
      Math.abs(k) < 1
        ? `You divided by ${plainNumber(1 / k)} and left it out. An expression has no other side to balance it, so keep the ${plainNumber(1 / k)} in front.`
        : `This is ${plainNumber(k)} times the line before. An expression has no other side to balance it, so its value must not change.`,
    );
  }
  if (hasBrackets(next)) return slip("expansion", "Multiply your brackets back out to test them: they don't give the line before. Check the numbers and their signs.");
  if (hasBrackets(prev)) return slip("expansion", "Check how you multiplied out the brackets: every term in one times every term in the other.");
  return slip("arithmetic", "This isn't equal to the line before. Collect like terms only, and check each number and sign.");
}

/** x⁵ × x³ as x¹⁵, x⁶ ÷ x² as x³ and (x²)³ as x⁵. */
function indexSlips(json: MathJson): MathJson[] {
  const found: MathJson[] = [];
  const power = (n: MathJson): [MathJson, MathJson] | null => (headOf(n) === "Power" ? [(n as MathJson[])[1]!, (n as MathJson[])[2]!] : null);
  for (const { node, replace } of nodes(json)) {
    const h = headOf(node);
    const p = Array.isArray(node) ? node.slice(1) : [];
    const [a, b] = [p[0], p[1]].map((x) => (x === undefined ? null : power(x)));
    if ((h === "Multiply" || h === "InvisibleOperator" || h === "Divide") && p.length === 2 && a && b && is(a[0], b[0])) {
      found.push(replace(["Power", a[0], [h === "Divide" ? "Divide" : "Multiply", a[1], b[1]]]));
    }
    const inner = h === "Power" ? power(headOf(p[0]!) === "Delimiter" ? (p[0] as MathJson[])[1]! : p[0]!) : null;
    if (inner) found.push(replace(["Power", inner[0], ["Add", inner[1], p[1]!]]));
  }
  return found;
}

function readExpression(latex: string): { parts: MathJson[]; written: MathJson; equation: boolean } | { problem: string } {
  const line = readLine(latex);
  if (line.kind === "unreadable") return { problem: line.reason };
  if (line.kind === "expression") return { parts: line.parts, written: asWritten(line), equation: line.parts.length > 1 };
  if (line.equations.length > 1) return { problem: "Write one expression on this line, equal to the line before." };
  const { lhs, rhs, raw } = line.equations[0]!;
  return { parts: [lhs, rhs], written: raw?.rhs ?? rhs, equation: true };
}

export interface RewriteProblem {
  start: string;
  goal?: RewriteGoal;
  /** The answer key's expression, in LaTeX; absent for homework. */
  key?: string;
}

export function checkRewrite(problem: RewriteProblem, lines: readonly string[]): LineCheck[] {
  const start = readLine(problem.start);
  if (start.kind !== "expression") return lines.map(() => ({ status: "unchecked", message: TRUSTED }));
  const target = start.parts[start.parts.length - 1]!;
  const key = problem.key ? parseLatexRaw(problem.key) : null;
  let prev = asWritten(start);
  let prevName = "the question";
  const out: LineCheck[] = [];
  for (const [i, latex] of lines.entries()) {
    const read = readExpression(latex);
    if ("problem" in read) return [...out, { status: "unreadable", message: read.problem }];
    const each = read.parts.map((part) => equalExpressions(part, target));
    if (each.includes(false)) {
      const [first, ...rest] = read.parts;
      if (rest.length > 0 && !each.includes(true) && rest.every((part) => equalExpressions(first!, part) === true)) {
        out.push({ status: "unchecked", message: SIDE_WORK });
        continue;
      }
      const at = each.indexOf(false);
      const why = nameSlip(prev, at === each.length - 1 ? read.written : read.parts[at]!, read.equation);
      return [...out, { status: "wrong", slip: why, message: `Line ${i + 1} isn't equal to ${prevName}. ${why.detail}` }];
    }
    if (each.includes(null)) out.push({ status: "unchecked", message: TRUSTED });
    else out.push({ status: "ok", final: isFinished(read.written, problem.goal ?? "simplify", key) });
    prev = read.written;
    prevName = `line ${i + 1}`;
  }
  return out;
}

/** What a question asks to be done to its expression, or null. */
export function rewriteGoal(text: string): RewriteGoal | null {
  if (/\bfactori[sz]/i.test(text)) return "factorise";
  if (/\bexpand|\bmultiply out|\bremove the brackets/i.test(text)) return "expand";
  return /\bsimplify|\bsimplest form/i.test(text) ? "simplify" : null;
}

/** "Factorise completely x² + 5x + 6" typed as plain text: the expression, in LaTeX. Words after it are not read. */
export function plainExpression(text: string): string | null {
  const m = /^(?:simplify|expand|factori[sz]e)(?:\s+(?:completely|fully|the(?:\s+following)?(?:\s+quadratic)?(?:\s+expression)?))*\s*:?\s+([^=?,]+?)\.?\s*$/i.exec(text.replace(/\s+/g, " ").trim());
  if (!m || /[a-z]{4,}|\b(?:of|by|to|in|if|and|the|sin|cos|tan|log|sec|cot)/i.test(m[1]!)) return null;
  return unicodeToLatex(m[1]!.replace(/[−–]/g, "-"));
}

/** An expression in one or more letters that is not already in the form asked for. */
export function readRewrite(start: string, goal: RewriteGoal, key: string | null): { start: string; goal: RewriteGoal; key?: string } | null {
  const line = readLine(start);
  if (line.kind !== "expression" || line.parts.length !== 1 || freeSymbols(line.parts[0]!).size === 0) return null;
  const target = line.parts[0]!;
  if (equalExpressions(target, target) !== true) return null;
  const keyRaw = key === null ? null : parseLatexRaw(key);
  if (isFinished(asWritten(line), goal, keyRaw)) return null;
  if (key === null) return { start, goal };
  const keyJson = parseLatex(key);
  // The key must be the same expression and itself count as finished, or the student could never get there.
  if (keyJson === null || keyRaw === null || equalExpressions(keyJson, target) !== true || !isFinished(keyRaw, goal, keyRaw)) return null;
  return { start, goal, key };
}

/** Whether a hint states the finished expression. */
export function rewriteLeaks(text: string, problem: RewriteProblem): boolean {
  const start = parseLatex(problem.start);
  const key = problem.key ? parseLatexRaw(problem.key) : null;
  if (start === null) return false;
  const pieces = [...text.matchAll(/\$\$?([^$]+)\$\$?|\\\(([\s\S]+?)\\\)/g)].flatMap((m) => (m[1] ?? m[2] ?? "").split("="));
  return pieces.some((piece) => {
    const [json, raw] = [parseLatex(piece), parseLatexRaw(piece)];
    return json !== null && raw !== null && equalExpressions(json, start) === true && isFinished(raw, problem.goal ?? "simplify", key);
  });
}

/** The next move, by what was asked and the shape of the latest line. Names a method, never the line. */
export function rewriteHint(latest: string, goal: RewriteGoal): string {
  const json = parseLatexRaw(latest.split("=").pop() ?? latest);
  const terms = json === null ? [] : flatTerms(json);
  if (goal === "expand") {
    return json !== null && hasBrackets(json)
      ? "Multiply each term in the first bracket by each term in the second, signs and all, and write every product down."
      : "The brackets are gone. Now collect the like terms.";
  }
  if (goal === "factorise") {
    if (terms.length === 1) return "Look inside each bracket: is there still a number or letter that divides every term, or a difference of two squares?";
    if (terms.length === 2) return "First look for a number or a letter that divides both terms. If there is none, is it a difference of two squares, $a^2 - b^2 = (a-b)(a+b)$?";
    if (terms.length === 3) return "Take out anything common to all three terms first. Then look for two numbers that multiply to give (first number × last number) and add to give the middle one.";
    return "Group the terms in pairs, take out what each pair shares, and look for the same bracket in both.";
  }
  if (json !== null && nodesHave(json, "Divide")) {
    return terms.length > 1
      ? "Write the fractions over one common denominator first, then tidy the top."
      : "Factorise the top and the bottom, then cancel a factor they share. Only factors cancel, never single terms.";
  }
  if (json !== null && hasBrackets(json)) return "Multiply out the brackets first, watching any minus in front, then collect like terms.";
  if (terms.length === 1) return "Work with the numbers first, then each letter in turn: add the indices when you multiply, take them away when you divide.";
  return "Collect like terms: only terms with exactly the same letters and powers go together.";
}

function nodesHave(json: MathJson, head: string): boolean {
  for (const { node } of nodes(json)) if (headOf(node) === head) return true;
  return false;
}
