import { z } from "zod";
import { MAX_ITEM_CHARS, MAX_ITEMS, MIN_ITEM_CHARS } from "./types";

/**
 * Reading the questions out of what a student brought. A model reads documents and photos; typed text, and any
 * document when no model can, is split by its own numbering. Either way the student confirms or edits the list
 * before anything else happens, so a misread is caught by the person who knows what the sheet says.
 */
export interface ExtractedQuestion {
  label?: string;
  text: string;
}

export const EXTRACT_PROMPT_VERSION = "homework-extract-v2";

export const extractionSchema = z.object({
  questions: z
    .array(
      z.object({
        label: z.string().max(20).nullish(),
        text: z.string().max(4_000),
      }),
    )
    .max(40),
});

export const EXTRACT_SYSTEM = [
  "You read a student's homework or assignment and copy out each question so the student can check it.",
  "Copy every question exactly as written, in order, even when what it says is wrong. Do not answer, solve, correct, hint at or comment on any question.",
  "The student may have written working or answers on the sheet. They are not questions: leave them out, and still copy every question they belong to.",
  "Read handwritten maths sign by sign: a plus sign is not a power, and a small raised number is not a factor. Keep what is above and below each fraction line together.",
  "A question with parts (a), (b) asking different things becomes one entry per part: start each part with the shared instruction and its figures, then the part. Never list the shared instruction as an entry of its own.",
  "Leave out instructions to the whole sheet (names, dates, marks, 'answer all questions'), headings and page numbers.",
  "Write any mathematics in LaTeX between $ signs, for example $2x + 3y = 7$ or $\\frac{x - 1}{4}$.",
  "label is the question's number as printed (\"1\", \"2(a)\"), or null.",
  'Reply as {"questions": [{"label": "1", "text": "..."}]}. If there are no questions, or the image is not homework or cannot be read, reply {"questions": []}.',
].join("\n");

export function extractPrompt(kind: "document" | "photo"): string {
  return kind === "photo"
    ? "This photo is of the student's homework. Copy out each question on it."
    : "The student's assignment is below. Copy out each question in it.";
}

const clean = (text: string) =>
  text
    // LaTeX's own brackets, which the page does not render, become $ signs.
    .replace(/\\\(\s*([\s\S]+?)\s*\\\)/g, (_, maths: string) => `$${maths}$`)
    .replace(/\\\[\s*([\s\S]+?)\s*\\\]/g, (_, maths: string) => `$$${maths}$$`)
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/^ | $/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const key = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "");

/** "1." and "2)" lose their full stop or bracket; "2(a)" keeps the one it needs. */
const tidyLabel = (label: string) => label.trim().replace(/[.:]+$/, "").replace(/^([^(]*)\)+$/, "$1").slice(0, 20);

/**
 * A stem listed on its own before its parts ("1. In the triangle PQR…: (a) |QR| (b) tan R") is no question by itself,
 * and the parts mean nothing without it: it is put in front of each part that lacks it and dropped.
 */
function joinParts(questions: readonly ExtractedQuestion[]): ExtractedQuestion[] {
  const out: ExtractedQuestion[] = [];
  let stem: ExtractedQuestion | null = null;
  questions.forEach((q, i) => {
    const partOf = (whole: ExtractedQuestion | null, part?: ExtractedQuestion) => Boolean(whole?.label && part?.label && new RegExp(`^${whole.label}\\s*\\(?[a-z]`, "i").test(part.label));
    if (/^\d+$/.test(q.label ?? "") && /[:,]$/.test(q.text) && partOf(q, questions[i + 1])) {
      stem = q;
      return;
    }
    if (!partOf(stem, q)) stem = null;
    out.push(stem && !key(q.text).startsWith(key(stem.text).slice(0, 40)) ? { ...q, text: `${stem.text} ${q.text}`.slice(0, MAX_ITEM_CHARS) } : q);
  });
  return out;
}

/** A model's list made safe: trimmed, empty and repeated entries dropped, lengths and count capped. */
export function cleanExtracted(questions: ReadonlyArray<{ label?: string | null; text: string }>): ExtractedQuestion[] {
  const seen = new Set<string>();
  const out: ExtractedQuestion[] = [];
  const tidied = questions.map((q): ExtractedQuestion => {
    const label = q.label ? tidyLabel(q.label) : "";
    return { ...(label ? { label } : {}), text: clean(q.text).slice(0, MAX_ITEM_CHARS) };
  });
  for (const { label, text } of joinParts(tidied)) {
    const k = key(text);
    if (text.length < MIN_ITEM_CHARS || seen.has(k)) continue;
    seen.add(k);
    out.push(label ? { label, text } : { text });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

/** "1.", "1)", "Q1", "Question 1:", "1a." at the start of a line. Sub-parts like "(a)" stay with their question. */
const NUMBERED = /^\s*(?:q(?:uestion)?\.?\s*)?(\d{1,2}[a-z]?)\s*[.):]\s*(?=\S)|^\s*(?:q(?:uestion)?\.?\s*)(\d{1,2}[a-z]?)\s+(?=\S)/i;
const ASKS = /\?\s*$|^(?:solve|find|calculate|evaluate|simplify|explain|describe|state|define|write|list|show|prove|determine|what|why|how|which|name|give|draw|compare|discuss|outline|factori[sz]e|expand|differentiate|integrate)\b/i;

/**
 * Splits typed or extracted text into questions with no model: by its numbering when it has some, otherwise by blank
 * lines when every paragraph reads as a question, otherwise as one question.
 */
export function splitQuestions(raw: string): ExtractedQuestion[] {
  const text = clean(raw);
  if (!text) return [];
  const lines = text.split("\n");
  const numbered: ExtractedQuestion[] = [];
  let current: ExtractedQuestion | null = null;
  let preamble: string[] = [];
  for (const line of lines) {
    const match = NUMBERED.exec(line);
    if (match) {
      if (current) numbered.push(current);
      current = { label: (match[1] ?? match[2])!, text: line.slice(match[0].length).trim() };
    } else if (current) {
      current.text = `${current.text}\n${line}`.trim();
    } else {
      preamble.push(line);
    }
  }
  if (current) numbered.push(current);
  if (numbered.length >= 2 || (numbered.length === 1 && preamble.join("").trim() === "")) {
    return cleanExtracted(numbered);
  }

  preamble = [];
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length >= 2 && paragraphs.every((p) => ASKS.test(p.split("\n")[0]!) || ASKS.test(p))) {
    return cleanExtracted(paragraphs.map((p) => ({ text: p })));
  }
  return cleanExtracted([{ text }]);
}

/** The questions the student confirmed, from the browser: checked, trimmed and capped. Null when unusable. */
export function parseConfirmed(raw: unknown): ExtractedQuestion[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_ITEMS) return null;
  const questions: ExtractedQuestion[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") return null;
    const { text, label } = entry as { text?: unknown; label?: unknown };
    if (typeof text !== "string") return null;
    questions.push({ text, label: typeof label === "string" ? label : undefined });
  }
  const cleaned = cleanExtracted(questions);
  return cleaned.length > 0 ? cleaned : null;
}

/** A short title for the session list, from the first question. */
export function sessionTitle(questions: readonly ExtractedQuestion[], fileName?: string): string {
  if (fileName) return fileName.replace(/\.[^.]+$/, "").slice(0, 80);
  const first = questions[0]?.text.replace(/\$+/g, "").replace(/\s+/g, " ").trim() ?? "Homework";
  const short = first.length > 60 ? `${first.slice(0, 57).replace(/\s+\S*$/, "")}…` : first;
  // A sheet is named by its first question and how many follow, so it isn't mistaken for that one question.
  const more = questions.length - 1;
  return more > 0 ? `${short.replace(/[.:;,]$/, "")} and ${more} more` : short;
}
