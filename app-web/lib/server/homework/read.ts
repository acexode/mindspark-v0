import "server-only";
import { EXTRACT_SYSTEM, cleanExtracted, extractPrompt, extractionSchema, splitQuestions, type ExtractedQuestion } from "@/lib/domain/homework/extract";
import { MAX_TYPED_CHARS, MIN_ITEM_CHARS, type HomeworkSource } from "@/lib/domain/homework/types";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { runStructuredTask } from "@/lib/server/ai/structured";
import type { TutorProvider } from "@/lib/server/ai/providers";
import { ExtractError, fromUpload } from "@/lib/server/materials/extract";

/**
 * Turning what the student brought into a list of questions to confirm. Typed text is split by its numbering, with
 * no model (the student wrote it; they will confirm it). A document is read by a model when one is available and
 * split by its numbering otherwise. A photo needs the online vision model: with none, the student is asked to type
 * the question, and told why. Photos are read once and never stored.
 */
export class HomeworkReadError extends Error {
  constructor(
    message: string,
    readonly limited?: LimitKind,
  ) {
    super(message);
    this.name = "HomeworkReadError";
  }
}

export interface ReadResult {
  questions: ExtractedQuestion[];
  source: HomeworkSource;
  readBy: "model" | "split";
  fileName?: string;
  /** Set when a model could have read it but today's allowance was used up. */
  limited?: LimitKind;
}

/** Only this much of a document is read for questions: an assignment is short, a textbook chapter is not homework. */
const MAX_DOCUMENT_CHARS = 14_000;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES: Array<{ mime: string; signature: number[] }> = [
  { mime: "image/jpeg", signature: [0xff, 0xd8, 0xff] },
  { mime: "image/png", signature: [0x89, 0x50, 0x4e, 0x47] },
  { mime: "image/webp", signature: [0x52, 0x49, 0x46, 0x46] },
];

export function readTyped(raw: string): ReadResult {
  const text = raw.trim();
  if (text.length < MIN_ITEM_CHARS) throw new HomeworkReadError("Type or paste your question first.");
  if (text.length > MAX_TYPED_CHARS) throw new HomeworkReadError(`That is too long to paste (over ${MAX_TYPED_CHARS.toLocaleString("en")} characters). Upload it as a file instead.`);
  return { questions: splitQuestions(text), source: "typed", readBy: "split" };
}

interface ModelOptions {
  providers?: readonly TutorProvider[];
}

export async function readDocument(name: string, bytes: Uint8Array, options: ModelOptions = {}): Promise<ReadResult> {
  let extracted;
  try {
    extracted = await fromUpload(name, bytes);
  } catch (error) {
    if (error instanceof ExtractError) throw new HomeworkReadError(error.message);
    throw error;
  }
  const source = extracted.source as HomeworkSource;
  const text = extracted.text.slice(0, MAX_DOCUMENT_CHARS);
  const result = await runStructuredTask({
    task: "homework-extract",
    schema: extractionSchema,
    system: EXTRACT_SYSTEM,
    prompt: extractPrompt("document"),
    data: [{ label: "assignment", text }],
    order: "online-first",
    maxTokens: 2_500,
    tier: "careful",
    providers: options.providers,
  });
  const fromModel = result.ok ? cleanExtracted(result.value.questions) : [];
  if (fromModel.length > 0) return { questions: fromModel, source, readBy: "model", fileName: name };
  const split = splitQuestions(text);
  if (split.length === 0) throw new HomeworkReadError("No questions could be found in that file. Paste the questions instead.");
  return { questions: split, source, readBy: "split", fileName: name, limited: result.ok ? undefined : result.limited };
}

export function photoType(bytes: Uint8Array): string | null {
  return PHOTO_TYPES.find((t) => t.signature.every((value, i) => bytes[i] === value))?.mime ?? null;
}

export async function readPhoto(bytes: Uint8Array, options: ModelOptions = {}): Promise<ReadResult> {
  if (bytes.byteLength === 0) throw new HomeworkReadError("That photo is empty.");
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new HomeworkReadError("That photo is too big. The limit is 5 MB.");
  const mime = photoType(bytes);
  if (!mime) throw new HomeworkReadError("That is not a photo Mindspark can read. Use a JPEG, PNG or WebP picture.");
  const result = await runStructuredTask({
    task: "homework-extract",
    schema: extractionSchema,
    system: EXTRACT_SYSTEM,
    prompt: extractPrompt("photo"),
    images: [{ data: bytes, mimeType: mime }],
    maxTokens: 2_500,
    tier: "careful",
    timeoutMs: 45_000,
    providers: options.providers,
  });
  if (!result.ok) {
    if (result.limited) throw new HomeworkReadError("Today's allowance for reading photos is used up. Type the question instead: typing always works.", result.limited);
    throw new HomeworkReadError(
      /online/.test(result.reason)
        ? "Reading a photo needs the online model, and none is available right now. Type the question instead: the help works just the same."
        : "The photo couldn't be read just now. Type the question instead, or try again in a moment.",
    );
  }
  const questions = cleanExtracted(result.value.questions);
  if (questions.length === 0) throw new HomeworkReadError("No questions could be read in that photo. Try a sharper, closer photo in good light, or type the question.");
  return { questions, source: "photo", readBy: "model" };
}
