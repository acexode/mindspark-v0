import { textProblem, tidy } from "@/lib/domain/classes/words";
import { COMMENT_MAX } from "@/lib/domain/school-results/progress";
import type { CardNotes } from "@/lib/domain/school-results/types";
import type { SentNotes } from "@/lib/server/school-results/notes";

/** One thing written about one student: "id|teacherComment", or "id|r:<rating key>". */
export type NoteValue = string | number | null;
export const noteId = (studentId: string, field: string) => `${studentId}|${field}`;

export const commentProblem = (text: string): string | null => {
  const clean = tidy(text);
  return clean === "" ? null : textProblem(clean, "A comment", COMMENT_MAX);
};

/** What is waiting, one line for each student, as the server takes it. */
export function toSend(batch: ReadonlyMap<string, NoteValue>): SentNotes[] {
  const by = new Map<string, SentNotes>();
  for (const [id, value] of batch) {
    const [studentId = "", field = ""] = id.split("|");
    const note = by.get(studentId) ?? { studentId };
    if (field.startsWith("r:")) note.ratings = { ...note.ratings, [field.slice(2)]: value as number | null };
    else if (field === "teacherComment" || field === "headComment") note[field] = String(value ?? "");
    by.set(studentId, note);
  }
  return [...by.values()];
}

/** The notes with one thing changed. */
export function withNote(notes: CardNotes, field: string, value: NoteValue): CardNotes {
  if (!field.startsWith("r:")) return { ...notes, [field]: String(value ?? "") };
  const ratings = { ...notes.ratings };
  if (value === null) delete ratings[field.slice(2)];
  else ratings[field.slice(2)] = value as number;
  return { ...notes, ratings };
}

/** Comments already written in this class, most used first: a teacher of sixty says some things more than once. */
export function usedComments(all: ReadonlyArray<string | undefined>, not: string, most = 4): string[] {
  const count = new Map<string, number>();
  for (const c of all) {
    const text = tidy(c);
    if (text && text !== tidy(not) && !commentProblem(text)) count.set(text, (count.get(text) ?? 0) + 1);
  }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, most).map(([text]) => text);
}
