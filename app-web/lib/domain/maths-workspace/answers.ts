import { parseLatex, unicodeToLatex } from "./engine";
import { expandPlusMinus } from "./line";
import { evaluate, freeSymbols, sameNumber } from "./evaluate";

/**
 * Answer-key text read as numbers: "$x = 2$ or $x = -3$", "−3/2", "$\frac{1}{4}$", "2 and 3", "{−1, 0, 1}".
 * Null when any part is not a plain number (units, words, an expression in a letter), so a question whose key we
 * cannot read is simply not offered in the workspace.
 */
const MATH_DELIMITERS = /\$\$?|\\\(|\\\)|\\\[|\\\]/g;

export function answerValues(text: string, variable?: string): number[] | null {
  const cleaned = text
    .replace(MATH_DELIMITERS, " ")
    .replace(/[−–]/g, "-")
    .replace(/\\(?:text|mathrm)\{\s*(or|and)\s*\}/gi, " or ")
    .replace(/\\(?:lor|quad|qquad|,|;)/g, " or ")
    .trim()
    // A set of answers, {2, 3}; the braces of \frac{1}{4} stay.
    .replace(/^\\?\{(.*)\\?\}$/, "$1")
    .trim();
  if (!cleaned) return null;

  const pieces = cleaned
    .split(/\s+or\s+|\s+and\s+|;|,(?!\d{3}\b)/i)
    .map((piece) => piece.trim())
    .filter(Boolean);
  if (pieces.length === 0) return null;

  const values: number[] = [];
  for (const piece of pieces) {
    const withoutName = piece.replace(new RegExp(`^${variable ?? "[a-z]"}\\s*=\\s*`, "i"), "").replace(/(\d),(\d{3})\b/g, "$1$2");
    if (!/^[-+0-9.\s\\a-z{}()^/*·√²±]+$/i.test(withoutName)) return null;
    const json = parseLatex(unicodeToLatex(withoutName));
    if (json === null || freeSymbols(json).size > 0) return null;
    for (const variant of expandPlusMinus(json)) {
      const value = evaluate(variant);
      if (!Number.isFinite(value)) return null;
      values.push(value);
    }
  }
  return values;
}

export function sameValues(a: readonly number[], b: readonly number[]): boolean {
  const x = [...new Set(a)].sort((p, q) => p - q);
  const y = [...new Set(b)].sort((p, q) => p - q);
  return x.length === y.length && x.every((v, i) => sameNumber(v, y[i]!, 1e-6));
}

/**
 * The option a final line amounts to, so a workspace answer is graded exactly like a tap on that option: the right
 * option if the values match the key, otherwise the first wrong option with the same values (its misconception, if
 * any, is then named), otherwise none, which grades as wrong.
 */
export function matchOption(
  options: ReadonlyArray<{ id: string; text: string }>,
  correctOptionId: string | undefined,
  values: readonly number[],
  variable?: string,
): string | undefined {
  const ordered = [...options].sort((a, b) => Number(b.id === correctOptionId) - Number(a.id === correctOptionId));
  return ordered.find((option) => {
    const parsed = answerValues(option.text, variable);
    return parsed !== null && sameValues(parsed, values);
  })?.id;
}
