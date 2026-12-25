import "server-only";
import { z } from "zod";
import { gapsIn, isMark, type Gaps } from "@/lib/domain/school-results/entry";
import type { Mark, Marks, ResultSheet } from "@/lib/domain/school-results/types";
import { sameMark } from "@/lib/domain/school-results/work-out";
import { plural } from "@/lib/domain/classes/labels";
import { actorOf } from "@/lib/server/school-lists/access";
import { record } from "@/lib/server/schools/log";
import { allOrNothing, Refused, type Outcome } from "@/lib/server/schools/outcome";
import { subjectNamesOf } from "@/lib/server/schools/view";
import type { SheetPass } from "./access";
import { termWords } from "./facts";

/**
 * Typing marks and handing them in. Everything here holds the sheet's row until it is done, so a mark on its way when
 * somebody hands the subject in is either in before that or refused, never slipped in afterwards.
 */
/** A whole class pasted at once, however large and however many parts. */
const MAX_CELLS = 2000;
const mark = z.union([z.number().min(0).max(100), z.literal("absent"), z.null()]);
export const cellsSchema = z.array(z.object({ studentId: z.string().max(60), partKey: z.string().max(60), was: mark, now: mark })).max(MAX_CELLS);
export type SentCell = z.infer<typeof cellsSchema>[number];

export type MarksOf = Record<string, Marks>;
export type SaveMarks =
  | { ok: true; /** Everything in the subject now, whoever typed it. */ marks: MarksOf; /** Not written: somebody else changed the cell since this screen last saw it. */ clashes: Array<{ studentId: string; partKey: string; theirs: Mark }>; /** Not written: students who are no longer on the class list. */ gone: string[] }
  | { ok: false; closed: boolean; message: string };

/** Why a subject can't be typed in now, or null. */
export function closedBecause(sheet: ResultSheet, subjectKey: string): string | null {
  if (sheet.status === "published") return "These results are published. An administrator can correct a mark.";
  if (sheet.status === "approved") return "These results have been approved. An administrator can open them again.";
  return sheet.handedIn[subjectKey] ? "This subject has been handed in. The class teacher or an administrator can give it back." : null;
}

const lines = (rows: Array<{ studentId: string; marks: Marks }>): MarksOf => Object.fromEntries(rows.map((r) => [r.studentId, r.marks]));

/** With no cells, only reads: what a screen that was away for a while asks for. */
export async function saveMarks(pass: SheetPass, subjectKey: string, cells: SentCell[]): Promise<SaveMarks> {
  let closed = false;
  const done = await allOrNothing(async () => {
    const sheet = await pass.repo.sheetById(pass.sheet.id, { lock: true });
    const why = sheet ? closedBecause(sheet, subjectKey) : "This page can't be found any more.";
    if (why || !sheet) {
      closed = true;
      throw new Refused(why ?? "");
    }
    const [scores, students, teaching] = await Promise.all([pass.repo.scores({ sheetIds: [sheet.id], subjectKey }), pass.repo.students({ classId: sheet.classId }), pass.repo.teaching({ classId: sheet.classId })]);
    const now = lines(scores);
    if (scores.length === 0 && !teaching.some((t) => t.subjectKey === subjectKey)) {
      closed = true;
      throw new Refused("This class doesn't take this subject any more.");
    }
    const clashes: Extract<SaveMarks, { ok: true }>["clashes"] = [];
    const gone = new Set<string>();
    const write: MarksOf = {};
    for (const c of cells) {
      const part = sheet.scheme.parts.find((p) => p.key === c.partKey);
      if (!part) continue;
      // Taken off the class list since the page was opened: not written, and said so.
      if (!students.some((s) => s.id === c.studentId)) {
        gone.add(c.studentId);
        continue;
      }
      if (!isMark(c.now, part.max)) throw new Refused(`A mark for ${part.name} is out of range. It is out of ${part.max}.`);
      const there = now[c.studentId]?.[c.partKey] ?? null;
      if (sameMark(there, c.now)) continue;
      if (!sameMark(there, c.was)) {
        clashes.push({ studentId: c.studentId, partKey: c.partKey, theirs: there });
        continue;
      }
      write[c.studentId] = { ...write[c.studentId], [c.partKey]: c.now };
    }
    await pass.repo.putScores(sheet.id, subjectKey, Object.entries(write).map(([studentId, marks]) => ({ studentId, marks })));
    const marks: MarksOf = { ...now };
    for (const [id, some] of Object.entries(write)) marks[id] = { ...marks[id], ...some };
    return { marks, clashes, gone: [...gone] };
  });
  return done.ok ? done : { ...done, closed };
}

export type HandIn = Outcome | { ok: false; message: string; gaps: Gaps };

/**
 * Hands a subject in. Refused, with their names, while anyone who takes it has a part with no mark. Students with no mark
 * at all must be the ones the teacher was shown and said don't take it (`without`).
 */
export async function handIn(pass: SheetPass, subjectKey: string, without: string[], now = new Date()): Promise<HandIn> {
  let gaps: Gaps | null = null;
  const done = await allOrNothing(async () => {
    const sheet = (await pass.repo.sheetById(pass.sheet.id, { lock: true }))!;
    const why = closedBecause(sheet, subjectKey);
    if (why) throw new Refused(why);
    const [scores, students] = [await pass.repo.scores({ sheetIds: [sheet.id], subjectKey }), await pass.repo.students({ classId: sheet.classId })];
    const found = gapsIn(students, lines(scores), sheet.scheme.parts);
    if (students.length === 0) throw new Refused("Nobody is on this class's list yet.");
    if (found.without.length === students.length) throw new Refused("There are no marks to hand in yet.");
    if (found.parts.length > 0 || found.without.some((w) => !without.includes(w.studentId))) {
      gaps = found;
      throw new Refused("Some marks are still missing.");
    }
    await pass.repo.changeSheet(sheet.id, { handedIn: { ...sheet.handedIn, [subjectKey]: { at: now.toISOString(), by: pass.staff.id } } });
    await say(pass, "results-handed-in", `Handed in ${nameOf(pass, subjectKey)} for ${pass.className}, ${termWords(pass.school, sheet)}: ${plural(students.length - found.without.length, "student")}`);
    return {};
  });
  return !done.ok && gaps ? { ...done, gaps } : done;
}

/** Opens a subject again so its marks can be changed. For the class teacher or an administrator, and only before approval. */
export function giveBack(pass: SheetPass, subjectKey: string): Promise<Outcome> {
  return allOrNothing(async () => {
    const sheet = (await pass.repo.sheetById(pass.sheet.id, { lock: true }))!;
    if (sheet.status !== "open") throw new Refused(closedBecause(sheet, subjectKey)!);
    if (!sheet.handedIn[subjectKey]) throw new Refused("This subject isn't handed in. Its marks can be changed now.");
    const handedIn = { ...sheet.handedIn };
    delete handedIn[subjectKey];
    await pass.repo.changeSheet(sheet.id, { handedIn });
    await say(pass, "results-given-back", `Gave ${nameOf(pass, subjectKey)} for ${pass.className} back to be changed`);
    return {};
  });
}

const nameOf = (pass: SheetPass, key: string) => subjectNamesOf(pass.school).get(key) ?? key;
export const say = (pass: SheetPass, action: Parameters<typeof record>[0]["action"], said: string, aboutId?: string) => record({ action, said, actor: actorOf(pass), schoolId: pass.school.id, ...(aboutId ? { aboutId } : {}) });
