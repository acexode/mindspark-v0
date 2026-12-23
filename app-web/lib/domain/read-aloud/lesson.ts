import { markdownChunks } from "@/lib/content/markdown-chunks";
import type { ContentBlock } from "@/lib/content/schema";
import { latexToSpeech } from "./latex";
import { speakParagraph, speakWhole, textToSpeech, type SpokenSentence } from "./text";

/**
 * Turns a lesson into an ordered list of things to say, each pointing at the element on the page it came from.
 *
 * A target names a block by its index and a "part": the n-th readable element inside that block, in document
 * order, where readable means it matches READABLE_PARTS and has no readable ancestor inside the block. The order
 * below follows the markup in features/lesson/components/content-block.tsx; keep the two in step.
 */
export const READABLE_PARTS = "h2, h3, h4, p, li, tr, figcaption, img, .math-block";

export type SpeechTarget =
  | { scope: "title" }
  | { scope: "block"; block: number; part?: number; selector?: string };

export interface SpeechSegment extends SpokenSentence {
  id: string;
  target: SpeechTarget;
}

export interface SpeakableQuestion {
  id: string;
  stem: string;
  options?: { id: string; text: string }[];
}

export interface LessonSpeechInput {
  title: string;
  blocks: ContentBlock[];
  /** Questions behind the lesson's check blocks, by id. Public shape only: no answer key is ever read. */
  questions?: Record<string, SpeakableQuestion>;
  /** The order options are shown in (they are shuffled on screen), by question id. */
  optionOrder?: Record<string, string[]>;
}

const CALLOUT_LABELS: Record<string, string> = {
  definition: "Definition", "key-point": "Key point", warning: "Watch out", example: "Example", "exam-tip": "Exam tip",
};

export function lessonSegments(input: LessonSpeechInput): SpeechSegment[] {
  const segments: SpeechSegment[] = [];
  const push = (target: SpeechTarget, sentences: SpokenSentence[]) => {
    for (const sentence of sentences) {
      if (!sentence.speech) continue;
      segments.push({ id: `s${segments.length}`, target, ...sentence });
    }
  };

  push({ scope: "title" }, [speakWhole(input.title)]);

  input.blocks.forEach((block, index) => {
    const at = (part?: number, selector?: string): SpeechTarget => ({ scope: "block", block: index, part, selector });
    for (const [part, sentences] of blockParts(block, input)) push(typeof part === "number" ? at(part) : at(undefined, part), sentences);
  });

  return segments;
}

type Part = [number | string, SpokenSentence[]];

function blockParts(block: ContentBlock, input: LessonSpeechInput): Part[] {
  switch (block.type) {
    case "hook":
      return [[0, speakParagraph(block.text)]];
    case "text":
      return markdownChunks(block.markdown).map((chunk, i): Part => {
        const heading = chunk.match(/^(#{2,4})\s+(.*)$/);
        return [i, heading ? [speakWhole(heading[2])] : speakParagraph(chunk)];
      });
    case "math":
      return withCaption([[0, [{ speech: latexToSpeech(block.latex) }]]], 1, block.caption);
    case "image":
      // The picture is read by its description; a decorative image (empty alt) is skipped.
      return withCaption(block.alt.trim() ? [[0, [speakWhole(block.alt, "Picture:")]]] : [], 1, block.caption, true);
    case "video":
      return [["video", [speakWhole(block.title, "There is a video here:")]]];
    case "table": {
      const parts: Part[] = [[0, [speakWhole(`A table with ${block.rows.length} ${block.rows.length === 1 ? "row" : "rows"}. The columns are ${listWords(block.headers)}.`)]]];
      block.rows.forEach((row, r) => {
        const cells = row.map((cell, c) => (block.headers[c] ? `${block.headers[c]}: ${cell}` : cell));
        parts.push([r + 1, [{ speech: cells.map(textToSpeech).join(". ") }]]);
      });
      return withCaption(parts, block.rows.length + 1, block.caption);
    }
    case "list":
      return block.items.map((item, i): Part => [i, [speakWhole(item, block.style === "number" ? `${i + 1}.` : "")]]);
    case "callout":
      return [
        [0, [speakWhole(block.title, `${CALLOUT_LABELS[block.variant] ?? ""}:`)]],
        [1, speakParagraph(block.text)],
      ];
    case "worked_example": {
      const parts: Part[] = [[0, [speakWhole(block.title, "Worked example:")]], [1, speakParagraph(block.prompt)]];
      block.steps.forEach((step, i) => {
        const latex = step.latex ? ` ${latexToSpeech(step.latex)}` : "";
        parts.push([i + 2, [{ speech: `Step ${i + 1}. ${textToSpeech(step.text)}${latex}`.trim() }]]);
      });
      parts.push([block.steps.length + 2, [speakWhole(block.answer, "Answer:")]]);
      return parts;
    }
    case "summary":
      return [[0, [{ speech: "Key points." }]], ...block.points.map((point, i): Part => [i + 1, [speakWhole(point)]])];
    case "interactive":
      return [[0, speakParagraph(block.fallbackText)]];
    case "check": {
      const question = input.questions?.[block.questionId];
      return question ? questionParts(question, input.optionOrder?.[question.id]) : [];
    }
    default:
      return [];
  }
}

/** A question and its options, in the order they are shown, by letter. Selectors match QuestionCard's markup. */
function questionParts(question: SpeakableQuestion, order?: string[]): Part[] {
  const parts: Part[] = [[0, [{ speech: "Quick check." }]], [".question-stem", [speakWhole(question.stem)]]];
  for (const [letter, option] of orderedOptions(question, order)) {
    parts.push([`[data-option-id="${cssEscape(option.id)}"]`, [speakWhole(option.text, `${letter}:`)]]);
  }
  if (!question.options?.length) parts.push([".numeric-answer", [{ speech: "Type your answer in the box." }]]);
  return parts;
}

function orderedOptions(question: SpeakableQuestion, order?: string[]): [string, { id: string; text: string }][] {
  const options = question.options ?? [];
  const sorted = order?.length
    ? order.map((id) => options.find((o) => o.id === id)).filter((o): o is { id: string; text: string } => Boolean(o))
    : options;
  return sorted.map((option, i) => [String.fromCharCode(65 + i), option]);
}

function withCaption(parts: Part[], index: number, caption: string | undefined, speakWholeCaption = false): Part[] {
  if (!caption) return parts;
  return [...parts, [index, speakWholeCaption ? [speakWhole(caption)] : speakParagraph(caption)]];
}

function listWords(words: string[]): string {
  const spoken = words.map(textToSpeech);
  return spoken.length <= 1 ? spoken.join("") : `${spoken.slice(0, -1).join(", ")} and ${spoken[spoken.length - 1]}`;
}

/** Option ids are content ids (letters, digits, dots, dashes); quotes and backslashes are escaped for the selector. */
function cssEscape(value: string): string {
  return value.replace(/["\\]/g, "\\$&");
}
