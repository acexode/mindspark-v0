import type { PublicPaperAnswer } from "@/lib/content/paper-question-schema";
import { parseInequality } from "./inequality";
import { readMaths, readNumber, tidy } from "./value";

/**
 * One answer box as the student typed it: what it says, or how to write it so that it can be read. The exam screen and
 * the marker both ask here, so what the student sees read back is exactly what is marked.
 */
export type BoxReading = { ok: true; latex: string } | { ok: false; hint: string };
type Around = { before?: string; after?: string };

/** Longest thing worth reading: a real answer is under 40 characters. */
export const MAX_TYPED = 120;

const LEFT_SIDE = /^\s*(?:dy\/dx|[a-z]\w{0,5}(?:⁻¹|\^\(?-1\)?)?\s*(?:\([a-z]\))?)\s*=\s*/i;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");

/** "cm²" also as cm2 and cm^2, with or without a space before it. */
function unitPattern(unit: string): RegExp | null {
  const plain = unit.replace(/\$|\\(?:text|mathrm|,|;|\s)|[{}]/g, "").replace(/\^/g, "").replace(/²/g, "2").replace(/³/g, "3").trim();
  if (!plain) return null;
  const pattern = [...plain].map((c) => (c === "2" ? "(?:²|\\^?2)" : c === "3" ? "(?:³|\\^?3)" : /\s/.test(c) ? "\\s*" : escape(c))).join("");
  return new RegExp(`\\s*${pattern}\\s*$`, "i");
}

/** The answer without what is printed round the box, which students often type again: "x = 12 cm" is 12. */
export function bare(text: string, around: Around = {}): string {
  let out = text.slice(0, MAX_TYPED).trim().replace(LEFT_SIDE, "");
  const before = around.before?.replace(/[$=]/g, "").trim();
  if (before && out.toLowerCase().startsWith(before.toLowerCase()) && !/^[\d(-]/.test(before)) out = out.slice(before.length);
  out = out.replace(/^\s*[£€¥₹]\s*/, "");
  const unit = around.after ? unitPattern(around.after) : null;
  if (unit) out = out.replace(unit, "");
  return out.replace(/\s*(?:°|degrees?)\s*$/i, "").trim();
}

/** Several values typed in one box: "2, 5", "2 and 5", "±3". */
export function listed(text: string): string[] {
  const parts = text.split(/\s*(?:;|,(?!\d{3}(?!\d))|\band\b|\bor\b)\s*/i).filter((part) => part.trim() !== "");
  return parts.flatMap((part) => (/^\s*±/.test(part) ? [part.replace("±", ""), part.replace("±", "-")] : [part]));
}

const EXAMPLES = {
  number: "Type it on one line, such as 12.5, 3/8, 2√5 or 36π.",
  expression: "Type it on one line, such as 3x^2 - 5x, (x + 3)(x - 2) or (x + 1)/(2x).",
  inequality: "Type it like x > 3 or -2 < x <= 5.",
};

function hintFor(text: string, kind: keyof typeof EXAMPLES, around: Around): string {
  const count = (c: string) => text.split(c).length - 1;
  if (count("(") !== count(")")) return "A bracket is missing: each ( needs a ).";
  if (/\d,\d/.test(text) && !/\d,\d{3}(?!\d)/.test(text)) return "Use a point for a decimal: 3.5, not 3,5.";
  if (kind === "inequality") return EXAMPLES.inequality;
  if (text.includes("=")) return `Type only the answer, without an equals sign. ${EXAMPLES[kind]}`;
  if (/\d\s+\d/.test(text)) return "There is a gap between two numbers. Type a mixed number as 3 1/2.";
  if (/[+\-*/^]\s*$/.test(text)) return "It stops part of the way. Finish it, or delete the last sign.";
  if (kind === "number" && /[a-z]/i.test(text.replace(/sqrt|cbrt|pi/gi, ""))) return around.after ? "Type only the number. The unit is already beside the box." : `Type only a number, without words or letters. ${EXAMPLES.number}`;
  return EXAMPLES[kind];
}

function readOne(text: string, kind: "number" | "expression", around: Around): BoxReading {
  const answer = bare(text, around);
  const maths = readMaths(answer);
  if (!maths || (kind === "number" && readNumber(answer) === null)) return { ok: false, hint: hintFor(answer, kind, around) };
  return { ok: true, latex: maths.latex };
}

/** Null for an empty box. */
export function readBox(answer: PublicPaperAnswer, text: string): BoxReading | null {
  if (text.trim() === "") return null;
  if (answer.kind === "written" || answer.kind === "choice") return { ok: true, latex: "" };
  if (answer.kind === "inequality") {
    const read = parseInequality(text);
    return read ? { ok: true, latex: read.latex } : { ok: false, hint: hintFor(text, "inequality", {}) };
  }
  if (answer.kind !== "numbers" || answer.labels) return readOne(text, answer.kind === "expression" ? "expression" : "number", answer);
  const read = listed(bare(text, answer)).map((part) => readOne(part, "number", answer));
  return read.find((r) => !r.ok) ?? (read.length > 0 ? { ok: true, latex: read.map((r) => (r.ok ? r.latex : "")).join(",\\; ") } : { ok: false, hint: EXAMPLES.number });
}

/** How many boxes an answer has. */
export const boxesOf = (answer: PublicPaperAnswer): number => (answer.kind === "numbers" ? answer.count : answer.kind === "written" ? 0 : 1);

/** The same letters as the key: a phone writes the first letter as a capital. */
export function sameLetters(text: string, key: ReadonlySet<string>): string {
  const mine = readMaths(text)?.letters ?? new Set<string>();
  const swap = (c: string) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());
  return tidy(text).replace(/sqrt|cbrt|pi|[a-z]/gi, (word) => (word.length === 1 && !key.has(word) && key.has(swap(word)) && !mine.has(swap(word)) ? swap(word) : word));
}
