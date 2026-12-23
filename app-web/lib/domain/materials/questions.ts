import { z } from "zod";
import { pointsAtOptions } from "@/lib/domain/assessment/option-order";
import { mendBackslashes } from "@/lib/domain/ai/structured";

/**
 * Questions a model wrote from a student's own material. They are unreviewed, so two rules apply:
 *   1. every question must quote the passage it came from, and that quote must really be in the text, and
 *   2. the answer key stays on the server until the student answers.
 */
export interface MaterialQuestion {
  id: string;
  stem: string;
  options: string[];
  /** Which option is right. Server-only until the question is answered. */
  correctIndex: number;
  explanation: string;
  /** The passage of the material the question is based on. */
  evidence: string;
}

/**
 * The only shape that may reach the browser before the student answers. The quoted passage is held back too: it is
 * usually the answer itself, so it is revealed with the result, like the key.
 */
export interface PublicMaterialQuestion {
  id: string;
  stem: string;
  options: string[];
}

export function toPublicMaterialQuestion(question: MaterialQuestion): PublicMaterialQuestion {
  return { id: question.id, stem: question.stem, options: question.options };
}

const rawQuestion = z.object({
  question: z.string(),
  options: z.array(z.string()).length(4),
  answer: z.union([z.number(), z.string()]),
  explanation: z.string().optional(),
  evidence: z.string().optional(),
});

/** Models wrap JSON in prose or code fences; take the outermost object or array. */
export function extractJson(raw: string): unknown {
  const unfenced = raw.replace(/```(?:json)?/gi, "");
  const start = unfenced.search(/[{[]/);
  if (start === -1) return null;
  const open = unfenced[start];
  const end = unfenced.lastIndexOf(open === "{" ? "}" : "]");
  if (end <= start) return null;
  try {
    return JSON.parse(mendBackslashes(unfenced.slice(start, end + 1)));
  } catch {
    return null;
  }
}

const words = (text: string) => text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? [];

/**
 * True when most of the quoted passage's words are in the section it claims to come from. Lenient about wording
 * (a small model paraphrases), strict about invention: a quote that is not in the text fails.
 */
export function isGrounded(evidence: string, sectionText: string): boolean {
  const quoted = words(evidence);
  if (quoted.length < 3) return false;
  const available = new Set(words(sectionText));
  const found = quoted.filter((word) => available.has(word)).length;
  return found / quoted.length >= 0.7;
}

/** Reads the model's `answer` as a 0-based index, a letter A-D, or the text of one option. */
function answerIndex(answer: number | string, options: string[]): number {
  if (typeof answer === "number") return Number.isInteger(answer) && answer >= 0 && answer < options.length ? answer : -1;
  const trimmed = answer.trim();
  const letter = /^\(?([A-Da-d])[).:]?$/.exec(trimmed);
  if (letter) return letter[1].toUpperCase().charCodeAt(0) - 65;
  if (/^[0-3]$/.test(trimmed)) return Number(trimmed);
  return options.findIndex((option) => option.trim().toLowerCase() === trimmed.toLowerCase());
}

export interface ParseOptions {
  rng?: () => number;
  makeId?: () => string;
}

function shuffled<T>(items: T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface ParsedBatch {
  questions: MaterialQuestion[];
  /** Questions the model wrote that were malformed or not grounded in the text. */
  dropped: number;
}

/** Turns a model's reply into valid, grounded questions with the options shuffled, and counts what was thrown away. */
export function parseQuestionBatch(raw: string, sectionText: string, options: ParseOptions = {}): ParsedBatch {
  const rng = options.rng ?? Math.random;
  const makeId = options.makeId ?? (() => `mq-${Math.random().toString(36).slice(2, 10)}`);
  const json = extractJson(raw);
  const list = Array.isArray(json) ? json : json && typeof json === "object" ? (json as { questions?: unknown }).questions : null;
  if (!Array.isArray(list)) return { questions: [], dropped: 0 };

  const questions: MaterialQuestion[] = [];
  let dropped = 0;
  for (const item of list) {
    const parsed = rawQuestion.safeParse(item);
    if (!parsed.success) {
      dropped++;
      continue;
    }
    const { question, answer, explanation, evidence } = parsed.data;
    const opts = parsed.data.options.map((o) => o.trim());
    const correct = answerIndex(answer, opts);
    const distinct = new Set(opts.map((o) => o.toLowerCase())).size === opts.length;
    if (question.trim().length < 10 || opts.some((o) => !o) || !distinct || correct < 0 || !evidence || !isGrounded(evidence, sectionText)) {
      dropped++;
      continue;
    }
    const places = opts.map((_, i) => i);
    const order = pointsAtOptions(opts) ? places : shuffled(places, rng);
    questions.push({
      id: makeId(),
      stem: question.trim(),
      options: order.map((i) => opts[i]),
      correctIndex: order.indexOf(correct),
      explanation: (explanation ?? "").trim() || "This is what the passage says.",
      evidence: evidence.trim(),
    });
  }
  return { questions, dropped };
}

export interface MaterialAnswerResult {
  correct: boolean;
  correctIndex: number;
  explanation: string;
  /** The passage of the student's material the question came from. */
  evidence: string;
}

export function gradeMaterialAnswer(question: MaterialQuestion, chosenIndex: number): MaterialAnswerResult {
  return { correct: chosenIndex === question.correctIndex, correctIndex: question.correctIndex, explanation: question.explanation, evidence: question.evidence };
}
