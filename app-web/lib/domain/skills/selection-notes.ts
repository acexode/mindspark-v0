import { z } from "zod";
import { CARD_TAGS, MAX_CARD_WORDS, type CardSet } from "@/lib/content/skills-schema";
import type { Curriculum } from "@/lib/domain/student/curriculum";
import { byCurriculum } from "@/lib/domain/tutor/voice";
import { isGrounded, wordCount } from "./grounding";

/**
 * Sticky notes from a highlighted passage (plan §5.2, selection input).
 * Prepared notes come first: reviewed notes for the lesson whose source quote
 * falls inside the passage. Otherwise a model writes a few, and each must quote
 * the passage it came from; a note whose quote is not there is dropped.
 */

export const MAX_SELECTION_NOTES = 6;
const MIN_SELECTION_NOTES = 2;

export const SELECTION_NOTES_VERSION = "selection-notes-v1";

/** What the model must return. Looser than prepared cards (ids are renumbered here). */
export const liveNotesSchema = z.object({
  title: z.string().min(2).max(80),
  cards: z
    .array(
      z.object({
        front: z.string().min(3).max(220),
        tag: z.enum(CARD_TAGS).optional(),
        sourceRef: z.string().min(6).max(160),
      }),
    )
    .min(1)
    .max(10),
});
export type LiveNotes = z.infer<typeof liveNotesSchema>;

const notesSystem = (reader: string) =>
  [
    `You write sticky notes for ${reader}, from one passage of their lesson.`,
    `Write ${MIN_SELECTION_NOTES} to ${MAX_SELECTION_NOTES} notes. Each note holds ONE idea in under ${MAX_CARD_WORDS} words: a definition, a formula, a key fact, a tip, or one thing to watch out for.`,
    "Use only what the passage says. Do not add facts from outside it.",
    'Every note must have "sourceRef": a short exact quote (6 to 120 characters) copied word for word from the passage, showing where the note comes from.',
    "Write maths in LaTeX between $ signs.",
    'Shape: {"title": string, "cards": [{"front": string, "tag": "definition"|"formula"|"fact"|"tip"|"warning", "sourceRef": string}]}',
  ].join("\n");

export const SELECTION_NOTES_SYSTEM = notesSystem("a secondary or university student in Nigeria");
export const selectionNotesSystem = (curriculum?: Curriculum): string => byCurriculum(curriculum, SELECTION_NOTES_SYSTEM, notesSystem("a Cambridge IGCSE student, who may live in any country"));

export function selectionNotesPrompt(passage: string): string {
  return `The lesson passage:\n"""\n${passage}\n"""\n\nThe student highlighted part of it (below). Write the notes about the highlighted part, using the passage for context.`;
}

function renumber(cards: CardSet["cards"]): CardSet["cards"] {
  return cards.slice(0, MAX_SELECTION_NOTES).map((card, index) => ({ ...card, id: `c${index + 1}` }));
}

/** Reviewed notes for the lesson that come from the highlighted passage, or null when too few do. */
export function preparedNotesForSelection(set: CardSet, passage: string, quote: string): CardSet | null {
  const from = (sources: string[]) => set.cards.filter((card) => card.sourceRef && isGrounded(card.sourceRef, sources));
  // Notes from the highlighted words themselves when there are enough; else from the blocks around them.
  const inQuote = from([quote]);
  const cards = inQuote.length >= MIN_SELECTION_NOTES ? inQuote : from([passage, quote].filter(Boolean));
  return cards.length >= MIN_SELECTION_NOTES ? { title: set.title, cards: renumber(cards) } : null;
}

/** Keeps the model's notes that quote the passage and stay short; null when too few survive. */
export function groundLiveNotes(notes: LiveNotes, passage: string, quote: string): CardSet | null {
  const sources = [passage, quote].filter(Boolean);
  const cards = notes.cards
    .filter((card) => isGrounded(card.sourceRef, sources) && wordCount(card.front) <= MAX_CARD_WORDS)
    .map((card) => ({ id: "c0", front: card.front, tag: card.tag, sourceRef: card.sourceRef }));
  return cards.length >= MIN_SELECTION_NOTES ? { title: notes.title, cards: renumber(cards) } : null;
}
