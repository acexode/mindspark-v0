import { unicodeToLatex } from "./engine";
import { sameNumber } from "./evaluate";
import { comparisonsIn, denominators, hasSign, isAnswer, plainSigns, readInequality, signsToLatex, spansOf, unknownIn } from "./inequality";
import { dependsOn, hasBrackets, headOf } from "./terms";
import { endsOf, sameSpans } from "./spans";
import { polynomialDegree } from "./polynomial";

/** Finding the inequality a bank question asks to be solved, and the nudge for the next step of one. */
const ASKS = /\b(solve|find|range of values|solution|satisf|what is)\b/i;
/** Older papers in plain text: "Solve the inequality x − 1 > 4(x + 2)", "… for which 1/x > 2 is true". */
const PLAIN = /(?:\binequality|\bfor which)\s*:?\s+([^?]*?[<>≤≥][^?]*?)(?:\s+is true)?\s*[.?]?\s*$/i;

/** The inequality as line 0. Two pieces of maths joined by "and" are one problem. */
function inequalityStart(statement: string, segments: readonly string[]): string | null {
  const found = segments.filter(hasSign);
  if (found.length === 1) return found[0]!;
  if (found.length === 2) return /\$\s*and\s*\$/i.test(statement) ? `${found[0]} \\text{ and } ${found[1]}` : null;
  if (found.length > 2 || segments.some((s) => s.length > 1)) return null;
  const plain = PLAIN.exec(statement.replace(/\s+/g, " ").trim());
  return plain ? plain[1]!.replace(/[−–]/g, "-").replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+|√|[½⅓⅔¼¾]/g, (c) => unicodeToLatex(c)) : null;
}

/** The problem, only when what we work out is exactly what the key says. */
export function readInequalityQuestion(statement: string, segments: readonly string[], key: string): { start: string; variable: string; ends: number[] } | null {
  const text = inequalityStart(statement, segments);
  if (!text || !ASKS.test(statement)) return null;
  const line = readInequality(text);
  const answer = readInequality(key.replace(/\$/g, " ").replace(/[−–]/g, "-"));
  if (typeof line === "string" || typeof answer === "string") return null;
  const variable = unknownIn(line);
  if (!variable || unknownIn(answer) !== variable) return null;
  const [asked, given] = [spansOf(line, variable), spansOf(answer, variable)];
  if (!asked || !given || asked.length === 0 || endsOf(asked).length === 0 || !sameSpans(asked, given) || isAnswer(line, variable, asked)) return null;
  return { start: signsToLatex(text), variable, ends: endsOf(asked) };
}

/** One nudge for the next step, from the shape of the latest line. */
export function inequalityHint(latest: string, variable: string): string {
  const line = readInequality(latest);
  if (typeof line === "string") return "Undo one operation at a time, doing the same to both sides.";
  const all = comparisonsIn(line);
  if (all.length > 1) {
    const threeParts = line.length === 1 && all.length === 2 && all[0]!.raw.rhs === all[1]!.raw.lhs;
    return threeParts
      ? "There are three parts here. Whatever you do, do it to all three, and turn both signs round if you divide by a negative number."
      : "Solve each inequality on its own first. Then write the numbers that fit both of them on one line, with the letter in the middle.";
  }
  const { lhs, rhs, raw } = all[0]!;
  if (denominators(["List", lhs, rhs], variable).length > 0) return "The letter is under a fraction, and it could be negative. Multiply both sides by the square of the bottom, so that the sign is safe.";
  const degree = Math.max(polynomialDegree(lhs, variable) ?? 1, polynomialDegree(rhs, variable) ?? 1);
  if (degree >= 2) {
    const zero = [raw.lhs, raw.rhs].some((side) => side === 0);
    if (!zero) return "Move every term to one side, so that the other side is 0.";
    const side = raw.rhs === 0 ? raw.lhs : raw.rhs;
    return hasBrackets(side) && headOf(side) !== "Add"
      ? "Each bracket is 0 at one number. Mark those numbers on a number line, then try one number from each part to see where the line is true."
      : "Factorise the side that is not 0. The numbers that make each bracket 0 are the ends of the answer.";
  }
  if (dependsOn(lhs, variable) && dependsOn(rhs, variable)) return "Collect the letters on one side and the numbers on the other, just as you would with =. If you can, keep the letter positive.";
  const withLetter = dependsOn(raw.lhs, variable) ? raw.lhs : raw.rhs;
  if (hasBrackets(withLetter)) return "Multiply out the bracket first, sign and all.";
  if (headOf(withLetter) === "Add" || headOf(withLetter) === "Subtract") return "Undo the number added or taken away first, by doing the opposite to both sides. That never turns the sign round.";
  const spans = spansOf(line, variable);
  const pointsTheSameWay = spans?.length === 1 && (spans[0]!.from === null) === (all[0]!.op.startsWith("<") === (withLetter === raw.lhs));
  return pointsTheSameWay
    ? "Get the letter on its own: divide by the number in front of it, or multiply if the letter is divided."
    : "The number with the letter is negative. When you divide or multiply both sides by it, what must happen to the sign?";
}

const NUMBER = String.raw`[-−]?\s*(?:\\frac\{-?\d+(?:\.\d+)?\}\{\d+\}|\d+(?:\.\d+)?(?:\s*/\s*\d+)?)`;

/** True when a hint compares the letter with one of the answer's end numbers. */
export function inequalityLeaks(text: string, ends: readonly number[], variable: string, valueOf: (text: string) => number | null): boolean {
  const plain = plainSigns(text.replace(/\$/g, " "));
  const beside = [new RegExp(String.raw`(?<![\d)a-z])${variable}\s*[<>≤≥=]\s*(${NUMBER})`, "g"), new RegExp(String.raw`(${NUMBER})\s*[<>≤≥]\s*${variable}(?![a-z^²])`, "g")];
  return beside.some((pattern) =>
    [...plain.matchAll(pattern)].some((m) => {
      const value = valueOf(m[1]!);
      return value !== null && ends.some((end) => sameNumber(end, value, 1e-6));
    }),
  );
}
