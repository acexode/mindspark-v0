import { z } from "zod";
import type { Box } from "./view";

/**
 * Notes on a drawing. The model is shown the picture with a light lettered grid over it, and answers with short notes
 * that each name a square; the app puts the note there. It never draws, and never says where in pixels, which models
 * do badly.
 */
export const NOTE_COLUMNS = ["A", "B", "C", "D", "E", "F"] as const;
export const NOTE_ROWS = 4;
export const MAX_NOTES = 5;
export const MAX_ASK = 300;

export const noteKinds = ["good", "hint", "error"] as const;
export type NoteKind = (typeof noteKinds)[number];

export interface DrawingNote {
  /** A square of the grid ("C2"), or "all" for the drawing as a whole. */
  target: string;
  kind: NoteKind;
  text: string;
}

export const notesSchema = z.object({
  notes: z.array(z.object({ target: z.string().max(20), kind: z.enum(noteKinds), text: z.string().trim().min(4).max(400) })).min(1).max(8),
});

export const NOTE_WORDS: Record<NoteKind, string> = { good: "Good", hint: "Think about", error: "Check this" };

/** What came back, made safe to show: known squares only, no repeats, the good things first and few enough to read. */
export function cleanNotes(raw: z.infer<typeof notesSchema>["notes"]): DrawingNote[] {
  const seen = new Set<string>();
  const notes = raw.flatMap((n): DrawingNote[] => {
    const text = n.text.replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").trim();
    const key = text.toLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    const cell = n.target.trim().toUpperCase();
    return [{ target: cellCentre(cell) ? cell : "all", kind: n.kind, text }];
  });
  const order: NoteKind[] = ["good", "error", "hint"];
  return notes.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)).slice(0, MAX_NOTES);
}

/** The middle of a grid square as shares of the picture, from its top left; null when there is no such square. */
export function cellCentre(cell: string): { across: number; down: number } | null {
  const column = (NOTE_COLUMNS as readonly string[]).indexOf(cell[0] ?? "");
  const row = Number(cell.slice(1));
  if (column < 0 || !Number.isInteger(row) || row < 1 || row > NOTE_ROWS) return null;
  return { across: (column + 0.5) / NOTE_COLUMNS.length, down: (row - 0.5) / NOTE_ROWS };
}

/** Where a note goes on the paper, given what the picture covered. */
export function notePlace(note: DrawingNote, box: Box): { x: number; y: number } | null {
  const at = cellCentre(note.target);
  return at && { x: box.minX + (box.maxX - box.minX) * at.across, y: box.maxY - (box.maxY - box.minY) * at.down };
}

export const NOTES_SYSTEM = [
  "You look at a student's drawing on a whiteboard and leave short, kind notes on it, like a good teacher walking past the desk.",
  "The student is in a Nigerian secondary school or university. Write plain, simple English in one or two short sentences per note. Speak to the student as \"you\".",
  `Over the picture is a faint grid the student cannot see: columns ${NOTE_COLUMNS[0]} to ${NOTE_COLUMNS.at(-1)} from left to right, rows 1 to ${NOTE_ROWS} from top to bottom. Put each note on the square it is about, like "C2", or "all" for the whole drawing. Never mention the grid.`,
  'kind is "good" for something done well, "error" for something that is wrong, "hint" for a question or a next thing to think about.',
  `Give 2 to ${MAX_NOTES} notes, with at least one "good" that is true and particular. Point to what is actually in the picture.`,
  "Never give the final answer to a question and never finish the work: say what to look at again.",
  "If you cannot make something out, say so in a hint and ask for a label. Do not guess at it. If you are not sure something is wrong, ask about it instead of calling it an error.",
  'Reply in this shape: {"notes":[{"target":"C2","kind":"good","text":"..."}]}',
].join("\n");

export function notesPrompt(input: { question?: string }): string {
  return input.question ? "This drawing was made for the question below. Look at the picture and leave your notes." : "Look at the picture and leave your notes. The student may have said below what it is.";
}
