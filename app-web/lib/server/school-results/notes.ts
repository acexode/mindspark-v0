import "server-only";
import { z } from "zod";
import { textProblem, tidy } from "@/lib/domain/classes/words";
import { COMMENT_MAX } from "@/lib/domain/school-results/progress";
import { isRating } from "@/lib/domain/school-results/scheme";
import type { CardNotes } from "@/lib/domain/school-results/types";
import { allOrNothing, Refused, type Outcome } from "@/lib/server/schools/outcome";
import type { SheetPass } from "./access";

/** Conduct ratings and comments, a few students at a time. The head's comment is an administrator's to write. */
export const notesSchema = z
  .array(
    z.object({
      studentId: z.string().max(60),
      /** Rating key -> 1 to 5, or null to take it away. */
      ratings: z.record(z.string().max(60), z.number().nullable()).optional(),
      teacherComment: z.string().max(1000).optional(),
      headComment: z.string().max(1000).optional(),
    }),
  )
  .max(200);
export type SentNotes = z.infer<typeof notesSchema>[number];

export const commentProblem = (text: string): string | null => (text === "" ? null : textProblem(text, "A comment", COMMENT_MAX));

export async function saveNotes(pass: SheetPass, sent: SentNotes[]): Promise<Outcome | { ok: false; closed: true; message: string }> {
  let closed = false;
  const shut = (message: string): never => {
    closed = true;
    throw new Refused(message);
  };
  const done = await allOrNothing(async () => {
    const sheet = (await pass.repo.sheetById(pass.sheet.id, { lock: true }))!;
    if (sheet.status === "published") shut("These results are published, so comments can't be changed.");
    const [rows, students] = [await pass.repo.cards(sheet.id), await pass.repo.students({ classId: sheet.classId })];
    const write = new Map<string, CardNotes>();
    for (const s of sent) {
      if (!students.some((x) => x.id === s.studentId)) continue;
      const notes: CardNotes = {};
      if (sheet.status === "approved" && (s.ratings || s.teacherComment !== undefined)) shut("These results have been approved. An administrator can open them again.");
      if (s.ratings) {
        const next = { ...(write.get(s.studentId)?.ratings ?? rows.find((r) => r.studentId === s.studentId)?.notes.ratings) };
        for (const [key, value] of Object.entries(s.ratings)) {
          if (!sheet.scheme.ratings.some((r) => r.key === key)) continue;
          if (value === null) delete next[key];
          else if (isRating(value)) next[key] = value;
          else throw new Refused("Rate from 1 to 5.");
        }
        notes.ratings = next;
      }
      for (const field of ["teacherComment", "headComment"] as const) {
        if (s[field] === undefined) continue;
        if (field === "headComment" && !pass.staff.admin) throw new Refused("Only an administrator writes the head's comment.");
        const text = tidy(s[field]);
        const wrong = commentProblem(text);
        if (wrong) throw new Refused(wrong);
        notes[field] = text;
      }
      if (Object.keys(notes).length > 0) write.set(s.studentId, { ...write.get(s.studentId), ...notes });
    }
    await pass.repo.putNotes(sheet.id, [...write].map(([studentId, notes]) => ({ studentId, notes })));
    return {};
  });
  return !done.ok && closed ? { ...done, closed: true } : done;
}
