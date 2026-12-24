import { cleanLatex, parseLatex, parseLatexRaw, type MathJson } from "./engine";
import { evaluate, freeSymbols, sameNumber } from "./evaluate";
import { isPlainValueJson } from "./final";
import type { Equation } from "./line";
import { solveOne } from "./solutions";
import { spansFrom, type Span } from "./spans";
import { dependsOn, fnOf, headOf, nodes } from "./terms";

/**
 * A line with <, >, ≤ or ≥ in it, read into comparisons and then into the numbers that make it true. The line is
 * split at its signs by hand, because an engine that tidies x > 3 into 3 < x would hide what the student wrote.
 */
export type Sign = "<" | "<=" | ">" | ">=";

export interface Comparison extends Equation {
  raw: { lhs: MathJson; rhs: MathJson };
  op: Sign;
}
/** Parts joined by "or", each a list of comparisons that must all be true: 1 < x < 3 is two of them. */
export type Inequality = Comparison[][];

const SIGNS: Array<[RegExp, string]> = [
  [/\\text(?:rm)?\{\s*(?:is\s+)?(?:less than or equal to|not more than|at most)\s*\}/gi, "≤"],
  [/\\text(?:rm)?\{\s*(?:is\s+)?(?:greater than or equal to|not less than|at least)\s*\}/gi, "≥"],
  [/\\text(?:rm)?\{\s*(?:is\s+)?less than\s*\}/gi, "<"],
  [/\\text(?:rm)?\{\s*(?:is\s+)?greater than\s*\}/gi, ">"],
  [/\\(?:leqslant|leq|le)(?![a-z])|<=/g, "≤"],
  [/\\(?:geqslant|geq|ge)(?![a-z])|>=/g, "≥"],
  [/\\lt(?![a-z])/g, "<"],
  [/\\gt(?![a-z])/g, ">"],
];
const OP: Record<string, Sign> = { "<": "<", "≤": "<=", ">": ">", "≥": ">=" };

/** Every way of writing a sign as the sign itself. */
export const plainSigns = (latex: string): string => SIGNS.reduce((text, [pattern, sign]) => text.replace(pattern, sign), latex);
export const hasSign = (latex: string): boolean => /[<>≤≥]/.test(plainSigns(latex));
/** For showing on the page: "x \\text{ is less than } 3" becomes "x < 3". */
export const signsToLatex = (latex: string): string =>
  plainSigns(latex).replace(/\s*≤\s*/g, " \\le ").replace(/\s*≥\s*/g, " \\ge ").replace(/\s*([<>])\s*/g, " $1 ");

export const turned = (op: Sign): Sign => (({ "<": ">", "<=": ">=", ">": "<", ">=": "<=" }) as const)[op];
export const isStrictSign = (op: Sign) => op === "<" || op === ">";
export const isLessSign = (op: Sign) => op === "<" || op === "<=";

const WORD = (word: string) => new RegExp(`\\\\(?:text|textrm|mathrm|operatorname)\\{\\s*${word}\\s*\\}|(?<![a-z\\\\])${word}(?![a-z])`, "gi");
const OR = new RegExp(`${WORD("or").source}|\\\\lor(?![a-z])`, "gi");
const AND = new RegExp(`${WORD("and").source}|\\\\land(?![a-z])`, "gi");

export const CANT_READ = "I can't read this line. Check for a missing number, bracket or sign.";
const TWO_WAYS = "The two signs should point the same way, like $a < x < b$. Otherwise write two inequalities joined by \"and\".";
const COMMA = "Join two inequalities with \"and\" or \"or\", not a comma.";

/** A chain a < f(x) < b, or one comparison. */
function chain(text: string): Comparison[] | string {
  const pieces = text.split(/([<>≤≥])/).map((p) => p.trim());
  if (pieces.length !== 3 && pieces.length !== 5) return CANT_READ;
  const sides = pieces.filter((_, i) => i % 2 === 0).map((piece) => ({ whole: parseLatex(piece), raw: parseLatexRaw(piece) }));
  if (sides.some((s) => s.whole === null || s.raw === null || headOf(s.whole) === "Equal")) return CANT_READ;
  const ops = pieces.filter((_, i) => i % 2 === 1).map((sign) => OP[sign]!);
  if (ops.length === 2 && isLessSign(ops[0]!) !== isLessSign(ops[1]!)) return TWO_WAYS;
  return ops.map((op, i) => ({ op, lhs: sides[i]!.whole!, rhs: sides[i + 1]!.whole!, raw: { lhs: sides[i]!.raw!, rhs: sides[i + 1]!.raw! } }));
}

/** The line, or a sentence saying why it cannot be read. */
export function readInequality(latex: string): Inequality | string {
  const text = plainSigns(cleanLatexKeepingWords(latex));
  if (/,(?!\d{3})/.test(text)) return COMMA;
  const parts: Inequality = [];
  for (const either of text.split(OR)) {
    const all: Comparison[] = [];
    for (const each of either.split(AND)) {
      const found = chain(each);
      if (typeof found === "string") return found;
      all.push(...found);
    }
    parts.push(all);
  }
  return parts;
}

/** cleanLatex reads "and" as "or", which is right for a list of roots and wrong here. */
function cleanLatexKeepingWords(latex: string): string {
  return cleanLatex(latex.replace(AND, " \\land ")).replace(/\\land/g, " \\text{and} ");
}

export const comparisonsIn = (line: Inequality): Comparison[] => line.flat();

/** The letter of a line in one unknown, or null. */
export function unknownIn(line: Inequality): string | null {
  const letters = new Set(comparisonsIn(line).flatMap((c) => [...freeSymbols(c.lhs), ...freeSymbols(c.rhs)]));
  return letters.size === 1 ? [...letters][0]! : null;
}

export function isTrueAt(c: Comparison, variable: string, x: number): boolean {
  const [l, r] = [evaluate(c.lhs, { [variable]: x }), evaluate(c.rhs, { [variable]: x })];
  if (!Number.isFinite(l) || !Number.isFinite(r)) return false;
  if (Math.abs(l - r) <= 1e-7 * Math.max(1, Math.abs(l), Math.abs(r))) return !isStrictSign(c.op);
  return isLessSign(c.op) ? l < r : l > r;
}

/** Numbers where a comparison can change from true to false: where its sides are equal, or one has no value. */
function turningNumbers(c: Comparison, variable: string): number[] | null {
  const [l, r] = [fnOf(c.lhs, variable), fnOf(c.rhs, variable)];
  const f = (x: number) => l(x) - r(x);
  const [a, b] = [f(0), f(1) - f(0)];
  if ([-3.7, 2.9, 11.3].every((x) => sameNumber(f(x), a + b * x, 1e-9))) return Math.abs(b) < 1e-12 ? [] : [Math.round((-a / b) * 1e9) / 1e9 + 0];
  const both: MathJson = ["List", c.lhs, c.rhs];
  if (/"(Sqrt|Root|Log|Ln|Lb|Sin|Cos|Tan|Abs)"/.test(JSON.stringify(both))) return null;
  const roots = solveOne({ lhs: c.lhs, rhs: c.rhs }, variable);
  if (roots.kind !== "finite") return null;
  const numbers = [...roots.roots];
  for (const bottom of denominators(both, variable)) {
    const zeros = solveOne({ lhs: bottom, rhs: 0 }, variable);
    if (zeros.kind !== "finite") return null;
    numbers.push(...zeros.roots);
  }
  return numbers;
}

/** The parts of a line that the unknown is divided by: 1/x has x. */
export function denominators(json: MathJson, variable: string): MathJson[] {
  return [...nodes(json)].flatMap(({ node }) => {
    const h = headOf(node);
    const p = node as MathJson[];
    if ((h === "Divide" || h === "Rational") && dependsOn(p[2]!, variable)) return [p[2]!];
    return h === "Power" && dependsOn(p[1]!, variable) && evaluate(p[2]!) < 0 ? [p[1]!] : [];
  });
}

/** The numbers that make the line true, or null when we cannot tell. */
export function spansOf(line: Inequality, variable: string): Span[] | null {
  const ends: number[] = [];
  for (const c of comparisonsIn(line)) {
    if ([...freeSymbols(c.lhs), ...freeSymbols(c.rhs)].some((letter) => letter !== variable)) return null;
    const found = turningNumbers(c, variable);
    if (!found) return null;
    ends.push(...found);
  }
  return spansFrom(ends, (x) => line.some((all) => all.every((c) => isTrueAt(c, variable, x))));
}

/** The letter alone against plain values, with nothing said twice: x > 4, −1 ≤ x < 3, x < −3 or x > 6. */
export function isAnswer(line: Inequality, variable: string, spans: readonly Span[]): boolean {
  const all = comparisonsIn(line);
  const value = (json: MathJson) => freeSymbols(json).size === 0 && isPlainValueJson(json);
  const ends = spans.reduce((n, s) => n + Number(s.from !== null) + Number(s.to !== null), 0);
  return all.length === ends && all.every((c) => (c.raw.lhs === variable && value(c.raw.rhs)) || (c.raw.rhs === variable && value(c.raw.lhs)));
}
