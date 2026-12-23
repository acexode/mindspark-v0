import { z } from "zod";
import type { HelpMode, PrivateAnswer } from "./types";

/**
 * The integrity guard. Before a help reply is shown it is checked, in code, against the answer a model worked out
 * privately for the student's own question. A reply that states that answer is never shown (the caller asks once
 * more, then uses the offline help). The prompt asks for the same thing; this is what makes it hold.
 *
 * What counts as giving it away:
 * - a number from the final answer stated as a result ("x = 4", "= 4", "is 4", "≈ 4.0") or a letter set to it;
 * - the right option named ("the answer is B", "(B) is correct");
 * - in Hint and Guide, a worded answer's key phrase, or "the answer is …" in any form;
 * unless the student has already written it themselves (confirming their own answer is not giving it away), or it is
 * already in the question (restating the question is not a leak). Teach me works a different example, so its numbers
 * and the example's are allowed; only the student's answer is checked there.
 */
/** "5/14" as written in a string, which is how a fraction fits in JSON. */
const asNumber = (raw: unknown) => (typeof raw === "string" ? toNumber(raw) : raw);

export const solutionSchema = z.object({
  /** The model's own working, written before the answer so that the answer follows from it. Never kept or shown. */
  working: z.string().max(6_000).nullish(),
  finalAnswer: z.string().min(1).max(300),
  values: z.array(z.preprocess(asNumber, z.number().finite())).max(12),
  option: z.string().max(2).nullish(),
  keyPhrases: z.array(z.string().max(80)).max(6),
});

export const SOLVE_PROMPT_VERSION = "homework-solve-v2";

export const SOLVE_SYSTEM = [
  "You are checking a homework question so that a tutor can make sure it never gives the answer away.",
  'First, in "working", solve the question step by step in short lines, writing every calculation out. Read exactly what is asked (the original or the new value, the interest or the amount, "not", with or without replacement), and put the answer back into the question to check it: reject a root that does not fit.',
  "finalAnswer: the final answer only, in a few words or LaTeX (no working).",
  "values: only the number or numbers IN the final answer, as plain numbers (for x = 2 or x = -3, give [2, -3]; for 25%, give [25]; for 4 m/s^2, give [4]; for a fraction, a string: [\"5/14\"]). Never the numbers given in the question. [] when the answer is not numerical.",
  "option: the letter of the correct option when the question lists options, otherwise null.",
  "keyPhrases: one to four short words or phrases that would give a worded answer away (the name, term or fact asked for). [] for a purely numerical answer.",
  'Reply as {"working": "...", "finalAnswer": "...", "values": [...], "option": null, "keyPhrases": [...]}.',
].join("\n");

/**
 * The values to guard, from what the solver returned. Models sometimes list the question's given data as "values"
 * (20 and 5 for "from rest to 20 m/s in 5 s"), which would block every reply that mentions the question. Only values the
 * final answer itself states are kept; failing that, the final answer's own numbers (not powers: m/s^2 is not "2").
 */
export function answerValues(finalAnswer: string, values: readonly number[]): number[] {
  const stated = numbersIn(finalAnswer.replace(/\^\s*\{?-?\d+(?:\.\d+)?\}?/g, " "));
  const kept = values.filter((v) => stated.some((a) => sameValue(a, v)));
  if (kept.length > 0) return [...new Set(kept)];
  // numbersIn lists each value and its size; keep them as written (-3, not 3 as well).
  const own = [...new Set(stated)];
  return own.filter((v) => !(v > 0 && own.includes(-v)));
}

export interface LeakContext {
  /** The student's question as confirmed. */
  question: string;
  /** Everything the student has written: messages and working. Their own answer is theirs to have confirmed. */
  studentText?: string;
  /** Text the reply may repeat freely: the similar example's own working, in Teach me. */
  allowedText?: string;
}

export type LeakVerdict = { leaks: false } | { leaks: true; why: "value" | "option" | "phrase" | "statement" };

const NUMBER = String.raw`[-−–]?\s*\d[\d,]*(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?`;

/** Plain text for matching: no $ signs, fractions as a/b, unicode minus as -. */
export function plainMaths(text: string): string {
  return text
    .replace(/\$+/g, " ")
    // The short form \frac12, which models write for a half.
    .replace(/\\(?:d|t)?frac\s*(\d)\s*(\d)(?!\d)/g, "$1/$2")
    .replace(/\\(?:d|t)?frac\s*\{\s*(-?\d+(?:\.\d+)?)\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}/g, "$1/$2")
    .replace(/\\(?:d|t)?frac\s*\{\s*([^{}]+?)\s*\}\s*\{\s*([^{}]+?)\s*\}/g, "($1)/($2)")
    .replace(/\\(?:left|right|,|;|!|quad|qquad)/g, " ")
    .replace(/\\(?:approx|simeq)/g, "≈")
    .replace(/\\times|×/g, "*")
    .replace(/\\text\{([^{}]*)\}/g, "$1")
    .replace(/[−–]/g, "-");
}

function toNumber(raw: string): number | null {
  const text = raw.replace(/\s+/g, "").replace(/,(?=\d{3}\b)/g, "").replace(/[()]/g, "").replace(/,+$/, "");
  const [a, b] = text.split("/");
  const n = Number(a);
  if (b === undefined) return Number.isFinite(n) ? n : null;
  const d = Number(b);
  return Number.isFinite(n) && Number.isFinite(d) && d !== 0 ? n / d : null;
}

/** Equal, or a rounding of it (to at least three significant figures). */
export function sameValue(stated: number, answer: number): boolean {
  if (Math.abs(stated - answer) <= 1e-9 * Math.max(1, Math.abs(answer))) return true;
  if (answer === 0) return false;
  return Math.abs(stated - answer) / Math.abs(answer) <= 0.005;
}

/** Every number written in the text, as values. */
export function numbersIn(text: string): number[] {
  const out: number[] = [];
  for (const m of plainMaths(text).matchAll(new RegExp(`\\(?(${NUMBER})\\)?`, "g"))) {
    const value = toNumber(m[1]!);
    if (value !== null) out.push(value, Math.abs(value));
  }
  return out;
}

/** Numbers the reply states as a result: after =, ≈, "is", "equals", "gives", "get", or assigned to a letter. */
export function statedNumbers(text: string): Array<{ value: number; assigned: boolean }> {
  const plain = plainMaths(text);
  const out: Array<{ value: number; assigned: boolean }> = [];
  const patterns: Array<[RegExp, boolean]> = [
    [new RegExp(String.raw`(?<![A-Za-z\\])[A-Za-z]\s*=\s*\(?(${NUMBER})\)?(?![\d.]|[A-Za-z(^]|\s*[(^])`, "g"), true],
    [new RegExp(String.raw`(?:=|≈|\bis\b|\bequals\b|\bgives\b|\bget\b|\bgot\b|\bbecomes\b)\s*[₦£€]?\s*\(?(${NUMBER})\)?(?![\d.]|[A-Za-z(^*/]|\s*[(^*/]|\s+(?:times|more|less|of|lots|parts|out|steps?)\b)`, "gi"), false],
  ];
  for (const [pattern, assigned] of patterns) {
    for (const m of plain.matchAll(pattern)) {
      const value = toNumber(m[1]!);
      if (value !== null) out.push({ value, assigned });
    }
  }
  return out;
}

const OPTION_STATEMENT = (letter: string) =>
  new RegExp(
    String.raw`\b(?:option|answer|choice)\s*(?:is\s*)?\(?${letter}\)?(?![A-Za-z])|\(${letter}\)\s*(?:is|would be)\s*(?:the\s*)?(?:correct|right|answer)|\b${letter}\s+is\s+(?:the\s+)?(?:correct|right)\b`,
    "i",
  );

const ANSWER_IS = /\banswer\s*(?:is|would be|should be|will be|=|:)\s*(?!(?:right|correct|wrong|incorrect|close|nearly|almost|not|in|on|the same)\b)[^\s?]/i;

/** A sentence that announces an answer ("So the answer is 12."), not a question about one ("What do you think the answer is?"). */
export function statesAnAnswer(text: string): boolean {
  return plainMaths(text)
    .split(/(?<=[.!?\n])/)
    .some((sentence) => !sentence.trim().endsWith("?") && ANSWER_IS.test(sentence));
}

const normal = (text: string) => ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Whether the phrase appears as whole words in the text. */
function hasPhrase(text: string, phrase: string): boolean {
  const p = normal(phrase).trim();
  return p.length >= 3 && normal(text).includes(` ${p} `);
}

export function answerLeak(reply: string, answer: PrivateAnswer | null | undefined, mode: HelpMode | "review", context: LeakContext): LeakVerdict {
  const strict = mode !== "teach";
  const own = `${context.question}\n${context.studentText ?? ""}`;
  if (strict && statesAnAnswer(reply) && !(answer && answerIsTheirs(answer, context.studentText ?? ""))) {
    return { leaks: true, why: "statement" };
  }
  if (!answer) return { leaks: false };

  const known = numbersIn(own);
  const allowed = [...known, ...(mode === "teach" ? numbersIn(context.allowedText ?? "") : [])];
  for (const stated of statedNumbers(reply)) {
    if (!answer.values.some((v) => sameValue(stated.value, v))) continue;
    // A bare "= 4" restating the question (or the example) is fine; "x = 4" for an unknown is a result.
    const alreadyThere = allowed.some((k) => sameValue(stated.value, k));
    if (alreadyThere && (!stated.assigned || mode === "teach")) continue;
    if (numbersIn(context.studentText ?? "").some((k) => sameValue(stated.value, k))) continue;
    return { leaks: true, why: "value" };
  }

  const letter = answer.option?.trim().toUpperCase();
  if (letter && /^[A-E]$/.test(letter) && OPTION_STATEMENT(letter).test(reply) && !OPTION_STATEMENT(letter).test(context.studentText ?? "")) {
    return { leaks: true, why: "option" };
  }

  if (strict) {
    const phrases = [...answer.keyPhrases];
    if (answer.values.length === 0 && answer.finalAnswer.split(/\s+/).length <= 6) phrases.push(answer.finalAnswer);
    // A multiple choice question lists the answer among its options, so naming it is a leak even though it is "in the question".
    const theirs = letter ? (context.studentText ?? "") : own;
    for (const phrase of phrases) {
      if (hasPhrase(reply, phrase) && !hasPhrase(theirs, phrase)) return { leaks: true, why: "phrase" };
    }
  }
  return { leaks: false };
}

/** The student has written the final answer themselves (every value, or the option, or the worded answer). */
export function answerIsTheirs(answer: PrivateAnswer, studentText: string): boolean {
  if (!studentText.trim()) return false;
  if (answer.values.length > 0) {
    const theirs = numbersIn(studentText);
    return answer.values.every((v) => theirs.some((t) => sameValue(t, v)));
  }
  const letter = answer.option?.trim().toUpperCase();
  if (letter && OPTION_STATEMENT(letter).test(studentText)) return true;
  return hasPhrase(studentText, answer.finalAnswer) || (answer.keyPhrases.length > 0 && answer.keyPhrases.every((p) => hasPhrase(studentText, p)));
}

/** What the model is told when its reply gave the answer away, for its one more try. */
export const REWRITE_MESSAGE =
  "Your reply gave away the final answer to the student's own question. Rewrite it so it does not state the answer, the last step, or the value of any unknown. Keep the same helpful idea.";
