import type { PaperAccuracy, PaperAnswer } from "@/lib/content/paper-question-schema";
import type { AnswerMark } from "./marking";
import { readNumber, tidy } from "./value";

type NumberAnswer = Extract<PaperAnswer, { kind: "number" }>;

const same = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), 1e-9);
const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));

/** To the nearest `unit`, halves away from zero, without floating point turning 2.675 into 2.67. */
export function roundTo(n: number, unit: number): number {
  const steps = Math.round(Number((Math.abs(n) / unit).toPrecision(12)));
  return Number((Math.sign(n) * steps * unit).toPrecision(12));
}

const power = (n: number) => (n === 0 ? 0 : Math.floor(Math.log10(Math.abs(n)) + 1e-12));

/** The size of the last figure asked for: 0.1 for 12.4659 to 3 significant figures. */
export function unitOf(value: number, accuracy: Exclude<PaperAccuracy, "exact">): number {
  if (accuracy === "1dp") return 0.1;
  if (typeof accuracy === "object" && "dp" in accuracy) return 10 ** -accuracy.dp;
  const figures = accuracy === "3sf" ? 3 : accuracy.sf;
  return 10 ** (power(value) - figures + 1);
}

/** The size of the last figure the student gave; null for a fraction, a root or a π, which are exact. */
function lastFigure(text: string): number | null {
  const plain = /^-?(\d*)\.?(\d*)$/.exec(text);
  if (plain) return plain[2] ? 10 ** -plain[2].length : 10 ** (/[1-9](0+)$/.exec(plain[1]!)?.[1]?.length ?? 0);
  const standard = /^-?\d+(?:\.(\d+))?\*10\^\(?(-?\d+)\)?$/.exec(text);
  return standard ? 10 ** (Number(standard[2]) - (standard[1]?.length ?? 0)) : null;
}

const asked = (accuracy: Exclude<PaperAccuracy, "exact">): string => {
  if (accuracy === "3sf") return "3 significant figures";
  const [n, what] = accuracy === "1dp" ? [1, "decimal place"] : "dp" in accuracy ? [accuracy.dp, "decimal place"] : [accuracy.sf, "significant figure"];
  return n === 0 ? "the nearest whole number" : `${n} ${what}${n === 1 ? "" : "s"}`;
};

const FORM_WORDS: Record<NonNullable<NumberAnswer["form"]>, string> = {
  "simplest-fraction": "The value is right. The question asks for a fraction in its simplest form.",
  surd: "The value is right. The question asks for a simplified surd: the smallest number under each root, and no root below the line.",
  "standard-form": "The value is right. The question asks for standard form: a number from 1 up to 10, times a power of 10.",
  "in-pi": "The value is right. The question asks for it in terms of π, so leave π in the answer.",
};

function squareFree(n: number): boolean {
  for (let k = 2; k * k <= n; k++) if (n % (k * k) === 0) return false;
  return n > 1;
}

/** Whether the answer is written the way the question asks. `text` is tidied. */
function hasForm(form: NonNullable<NumberAnswer["form"]>, text: string, value: number): boolean {
  if (form === "standard-form") return /^-?[1-9](\.\d+)?\*10\^\(?-?\d+\)?$/.test(text);
  if (form === "in-pi") return text.includes("pi");
  if (form === "simplest-fraction") {
    const mixed = /^-?\d+&(\d+)\/(\d+)$/.exec(text);
    const fraction = mixed ?? /^-?\(?-?(\d+)\/(\d+)\)?$/.exec(text);
    if (!fraction) return Number.isInteger(value) && /^-?\d+$/.test(text);
    return gcd(Number(fraction[1]), Number(fraction[2])) === 1 && fraction[2] !== "1" && (!mixed || Number(fraction[1]) < Number(fraction[2]));
  }
  const roots = [...text.matchAll(/sqrt\(?(\d+)\)?/g)].map((m) => Number(m[1]));
  if (roots.length === 0 || !roots.every(squareFree) || new Set(roots).size !== roots.length) return false;
  if (/\/\(?[^()+-]*sqrt|\/\([^()]*sqrt/.test(text)) return false;
  const single = /^\(?-?(\d*)\*?sqrt\(?\d+\)?\)?\/(\d+)$/.exec(text);
  if (single) return gcd(Number(single[1] || 1), Number(single[2])) === 1;
  const sum = /^\(-?(\d+)[+-](\d*)\*?sqrt\(?\d+\)?\)\/(\d+)$/.exec(text);
  return !sum || gcd(gcd(Number(sum[1]), Number(sum[2] || 1)), Number(sum[3])) === 1;
}

/** The value, and the value with 3.142 for π, which the papers allow. */
function acceptable(value: string): number[] {
  const text = tidy(value);
  return [text, ...(text.includes("pi") ? [text.replace(/pi/g, "(3.142)")] : [])].map(readNumber).filter((n) => n !== null);
}

function exactly(answer: NumberAnswer, text: string, n: number, values: number[]): AnswerMark {
  const value = values[0]!;
  if (same(n, value)) return !answer.form || hasForm(answer.form, text, value) ? { verdict: "right" } : { verdict: "nearly", note: FORM_WORDS[answer.form] };
  const last = lastFigure(text);
  const rounded = last !== null && power(n) - Math.round(Math.log10(last)) >= 2 && values.some((v) => Math.abs(n - v) <= last * 0.5000001);
  if (rounded && !Number.isInteger(value)) return { verdict: "nearly", note: answer.form ? FORM_WORDS[answer.form] : "The value is right but rounded. This answer should be exact." };
  return { verdict: "wrong" };
}

/** One number against the key. `typed` has already been read, so it is known to be a number. */
export function markNumber(answer: NumberAnswer, typed: string): AnswerMark {
  const text = tidy(typed);
  const n = readNumber(typed)!;
  if (answer.range) return answer.range[0] - 1e-9 <= n && n <= answer.range[1] + 1e-9 ? { verdict: "right" } : { verdict: "wrong" };
  const values = acceptable(answer.value);
  const { accuracy } = answer;
  if (accuracy === "exact") return exactly(answer, text, n, values);

  const value = values[0]!;
  const last = lastFigure(text);
  const inForm = (): AnswerMark => (!answer.form || hasForm(answer.form, text, value) ? { verdict: "right" } : { verdict: "nearly", note: FORM_WORDS[answer.form] });
  for (const v of values) {
    const unit = unitOf(v, accuracy);
    if (same(n, roundTo(v, unit))) return inForm();
    const further = last === null ? same(n, v) : last < unit * 0.999 && Math.abs(n - v) < last * 1.0000001;
    if (further) return typeof accuracy === "object" ? { verdict: "nearly", note: `The value is right. The question asks for it to ${asked(accuracy)}.` } : inForm();
    for (let coarser = unit * 10; power(n) - Math.round(Math.log10(coarser)) >= 1; coarser *= 10) {
      if (same(n, roundTo(v, coarser))) return { verdict: "nearly", note: `Right as far as it goes, but not accurate enough. Give it to ${asked(accuracy)}.` };
    }
  }
  const close = Math.abs(n - value) <= 0.01 * Math.abs(value);
  return { verdict: "wrong", ...(close && { note: "Very close. Check the rounding, and keep the full value on your calculator until the last step." }) };
}
