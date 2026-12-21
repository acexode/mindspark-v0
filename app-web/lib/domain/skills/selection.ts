import type { ContentBlock } from "@/lib/content/schema";
import { blockToGroundingText } from "@/lib/domain/tutor/grounding";
import { normaliseForMatch } from "./grounding";

/**
 * A highlighted passage as a skill input (plan §3.2): the text the student
 * selected plus the indexes of the lesson blocks it came from. Blocks have no
 * stable ids, so their position in the lesson is the reference; the server
 * re-reads those blocks itself, so the lesson text a skill sees is never the
 * client's copy.
 */
export interface SelectionInput {
  text: string;
  blocks: number[];
}

export interface ResolvedSelection {
  quote: string;
  passage: string;
  grounded: boolean;
  blocks: number[];
}

export const MAX_SELECTION_CHARS = 1500;
const MAX_QUOTE_CHARS = 800;
const MAX_PASSAGE_CHARS = 2500;

/** Collapses whitespace and caps a selection the way the server will, so the client can show the same thing. */
export function cleanSelection(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_SELECTION_CHARS);
}

export function resolveSelection(lessonBlocks: readonly ContentBlock[], input: SelectionInput): ResolvedSelection | null {
  const quote = cleanSelection(input.text).slice(0, MAX_QUOTE_CHARS);
  if (quote.length < 2) return null;
  const blocks = [...new Set(input.blocks)].filter((i) => Number.isInteger(i) && i >= 0 && i < lessonBlocks.length).sort((a, b) => a - b);
  // A check block's text is a question the student is about to answer; blockToGroundingText leaves it out.
  const passage = blocks
    .map((i) => blockToGroundingText(lessonBlocks[i]))
    .filter(Boolean)
    .join("\n\n")
    .slice(0, MAX_PASSAGE_CHARS);
  const grounded = passage.length > 0 && normaliseForMatch(passage).includes(normaliseForMatch(quote));
  return { quote, passage, grounded, blocks };
}
