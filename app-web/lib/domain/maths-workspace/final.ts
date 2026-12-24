import { cleanLatex, parseLatexRaw, toLatex, type MathJson } from "./engine";
import { freeSymbols, numberValue } from "./evaluate";

/**
 * When a line counts as an answer rather than more working.
 * - solve: every part is "letter = number" (or "number = letter"), e.g. x = 2 or x = −3;
 * - evaluate: a plain value as written: 8, −3/2, 0.25, 7 + 2√10, 2⁶. Not 16^(3/4), which is the question again.
 */
function head(json: MathJson): string | null {
  return Array.isArray(json) && typeof json[0] === "string" ? json[0] : null;
}

const parts = (json: MathJson): MathJson[] => (json as MathJson[]).slice(1);

function isInteger(json: MathJson): boolean {
  const n = numberValue(json);
  return n !== null && Number.isInteger(n);
}

function isNumberLiteral(json: MathJson): boolean {
  return typeof json === "number" || (typeof json === "object" && !Array.isArray(json) && "num" in json);
}

function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b);
}

/** 3/4, not 6/8 or 4/2. */
function lowestTerms(numerator: number, denominator: number): boolean {
  return Math.abs(denominator) > 1 && gcd(numerator, denominator) === 1;
}

function signedInteger(json: MathJson): number | null {
  if (head(json) === "Negate") {
    const inner = signedInteger(parts(json)[0]!);
    return inner === null ? null : -inner;
  }
  const n = numberValue(json);
  return n !== null && Number.isInteger(n) ? n : null;
}

/** √10 or 2√10. */
function isSurd(json: MathJson): boolean {
  const h = head(json);
  const p = h ? parts(json) : [];
  if (h === "Sqrt") return p.length === 1 && isInteger(p[0]!);
  return (h === "InvisibleOperator" || h === "Multiply") && p.length === 2 && isInteger(p[0]!) && isSurd(p[1]!);
}

/** 3, 0.25, 3/4, √10, 2√10, √3/2, 2^6, 1.2 × 10⁴. */
function isSimpleTerm(json: MathJson): boolean {
  if (isNumberLiteral(json) || isSurd(json)) return true;
  const h = head(json);
  const p = h ? parts(json) : [];
  if (h === "Divide" || h === "Rational") {
    // −1/4 typed on one line is read as (−1)/4.
    const [top, bottom] = [signedInteger(p[0]!), signedInteger(p[1]!)];
    if (top !== null && bottom !== null) return lowestTerms(top, bottom);
    return isSurd(p[0]!) && isInteger(p[1]!) && (numberValue(p[1]!) ?? 0) > 1;
  }
  if (h === "Power") return p.length === 2 && isInteger(p[0]!) && isInteger(p[1]!) && (numberValue(p[1]!) ?? 0) > 0;
  // Standard form: a number times a power of ten.
  if ((h === "Multiply" || h === "InvisibleOperator") && p.length === 2 && isNumberLiteral(p[0]!) && head(p[1]!) === "Power") {
    const [base, exponent] = parts(p[1]!);
    return numberValue(base!) === 10 && signedInteger(exponent!) !== null;
  }
  return false;
}

function isSignedTerm(json: MathJson): boolean {
  return head(json) === "Negate" ? isSimpleTerm(parts(json)[0]!) : isSimpleTerm(json);
}

/** Mixed numbers (1½) and surd forms (7 + 2√10) are values too; a longer sum is still working. */
export function isPlainValueJson(json: MathJson): boolean {
  if (isSignedTerm(json)) return true;
  const h = head(json);
  if (h === "InvisibleOperator") {
    const [whole, fraction] = parts(json);
    return parts(json).length === 2 && isInteger(whole!) && (head(fraction!) === "Divide" || head(fraction!) === "Rational");
  }
  if (h === "Add" || h === "Subtract") {
    const p = parts(json);
    const hasSurd = p.some((t) => JSON.stringify(t).includes('"Sqrt"'));
    return p.length === 2 && hasSurd && p.every(isSignedTerm);
  }
  return false;
}

/** The value a student wrote last on an "evaluate" line: the last part of a chain like 16^(3/4) = 2^3 = 8. */
export function lastValueLatex(latex: string): string {
  const pieces = latex.split("=");
  return pieces[pieces.length - 1]!.trim();
}

export function isPlainValue(latex: string): boolean {
  const json = parseLatexRaw(lastValueLatex(latex));
  return json !== null && isPlainValueJson(json);
}

const LISTS = new Set(["Or", "And", "Tuple", "List", "Sequence", "Delimiter"]);

/** Every `a = b` in a line as written, through "or", commas and brackets. */
function equalities(json: MathJson, into: MathJson[][]): void {
  const h = head(json);
  if (h === "Equal") into.push(json as MathJson[]);
  else if (h && LISTS.has(h)) parts(json).forEach((part) => equalities(part, into));
}

/** A value as written, allowing ± between two of them (x = 1 ± √2). */
function isAnswerValue(json: MathJson): boolean {
  if (freeSymbols(json).size > 0) return false;
  if (head(json) === "Measurement") return parts(json).every((p) => numberValue(p) === 0 || isPlainValueJson(p));
  return isPlainValueJson(json);
}

/** Every part of the line is "letter = value" (or "value = letter"), as the student wrote it. */
export function isSolvedForm(latex: string, variable: string): boolean {
  const json = parseLatexRaw(latex);
  if (json === null) return false;
  const found: MathJson[][] = [];
  equalities(json, found);
  return (
    found.length > 0 &&
    found.every((eq) => eq.length === 3 && ((eq[1] === variable && isAnswerValue(eq[2]!)) || (eq[2] === variable && isAnswerValue(eq[1]!))))
  );
}

/**
 * The letters a line gives a value to, each with that value in LaTeX as written: "x = 3, y = 1", "x = 6/2 = 3" (the
 * last part counts) and "(x, y) = (3, 1)". Empty when the line is still working, such as y = 7 − 2x.
 */
export function answerLetters(latex: string, letters: readonly string[]): Map<string, string> {
  const named = new Map<string, string>();
  const pair = /^\(\s*([a-z])\s*,\s*([a-z])\s*\)\s*=\s*\(([^,]+),([^,]+)\)$/i.exec(cleanLatex(latex));
  const json = parseLatexRaw(pair ? `${pair[1]}=${pair[3]},${pair[2]}=${pair[4]}` : latex);
  if (json === null) return named;
  const found: MathJson[][] = [];
  equalities(json, found);
  for (const eq of found) {
    const sides = eq.slice(1);
    const letter = sides.find((side): side is string => typeof side === "string" && letters.includes(side));
    const value = sides[0] === letter ? sides[sides.length - 1]! : sides[0]!;
    if (letter && value !== letter && isAnswerValue(value)) named.set(letter, toLatex(value));
  }
  return named;
}
