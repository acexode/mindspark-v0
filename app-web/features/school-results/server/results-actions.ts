"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { schoolAccess } from "@/lib/server/schools/access";
import { sheetAccess } from "@/lib/server/school-results/access";
import { correctionSchema, correctResult, lookAtCorrection, type CorrectionPlan, type SentCorrection } from "@/lib/server/school-results/corrections";
import { testsToUse, type TestToUse } from "@/lib/server/school-results/from-test";
import { cellsSchema, giveBack, handIn, saveMarks, type HandIn, type SaveMarks, type SentCell } from "@/lib/server/school-results/marks";
import { notesSchema, saveNotes, type SentNotes } from "@/lib/server/school-results/notes";
import { approve, openAgain, publish } from "@/lib/server/school-results/publish";
import { saveSchemes, type SaveSchemes } from "@/lib/server/school-results/sheets";
import type { ResultScheme } from "@/lib/domain/school-results/types";

/** Everything the results pages send. Each looks up afresh who is asking and what they may do with this sheet. */
export type Done = { ok: true } | { ok: false; message: string };
const UNREADABLE = "Something in that couldn't be read. Reload the page and try again.";
const id = (value: unknown) => (typeof value === "string" ? value.slice(0, 60) : "");
const refresh = (schoolId: string) => {
  revalidatePath(`/school/${schoolId}`, "layout");
  revalidatePath("/teach/results", "layout");
};

/** Autosave, so it refreshes no page: the table already shows what was typed, and takes in what others typed from the answer. */
export async function sendMarks(sheetId: string, subjectKey: string, cells: SentCell[]): Promise<SaveMarks> {
  const access = await sheetAccess(id(sheetId), "marks", id(subjectKey));
  if (!access.ok) return { ok: false, closed: true, message: access.message };
  const sent = cellsSchema.safeParse(cells);
  return sent.success ? saveMarks(access, id(subjectKey), sent.data) : { ok: false, closed: false, message: UNREADABLE };
}

export async function handInSubject(sheetId: string, subjectKey: string, without: string[]): Promise<HandIn> {
  const access = await sheetAccess(id(sheetId), "marks", id(subjectKey));
  if (!access.ok) return access;
  const ids = z.array(z.string().max(60)).max(500).safeParse(without);
  if (!ids.success) return { ok: false, message: UNREADABLE };
  const done = await handIn(access, id(subjectKey), ids.data);
  if (done.ok) refresh(access.school.id);
  return done;
}

export async function giveBackSubject(sheetId: string, subjectKey: string): Promise<Done> {
  const access = await sheetAccess(id(sheetId), "results");
  if (!access.ok) return access;
  const done = await giveBack(access, id(subjectKey));
  if (done.ok) refresh(access.school.id);
  return done;
}

export async function classTests(sheetId: string, subjectKey: string): Promise<{ ok: true; tests: TestToUse[] } | { ok: false; message: string }> {
  const access = await sheetAccess(id(sheetId), "marks", id(subjectKey));
  return access.ok ? { ok: true, tests: await testsToUse(access, id(subjectKey)) } : access;
}

export async function sendNotes(sheetId: string, notes: SentNotes[]): Promise<{ ok: true } | { ok: false; closed: boolean; message: string }> {
  const access = await sheetAccess(id(sheetId), "results");
  if (!access.ok) return { ok: false, closed: true, message: access.message };
  const sent = notesSchema.safeParse(notes);
  if (!sent.success) return { ok: false, closed: false, message: UNREADABLE };
  const done = await saveNotes(access, sent.data);
  return done.ok ? { ok: true } : { ok: false, closed: "closed" in done, message: done.message };
}

export async function approveSheet(sheetId: string, input: { nextTermStarts: string; leaveOff: string[] }): Promise<Done> {
  const access = await sheetAccess(id(sheetId), "decide");
  if (!access.ok) return access;
  const sent = z.object({ nextTermStarts: z.string().max(10), leaveOff: z.array(z.string().max(60)).max(60) }).safeParse(input);
  if (!sent.success) return { ok: false, message: UNREADABLE };
  const done = await approve(access, { nextTermStarts: sent.data.nextTermStarts || null, leaveOff: sent.data.leaveOff });
  if (done.ok) refresh(access.school.id);
  return done;
}

export async function openSheetAgain(sheetId: string): Promise<Done> {
  const access = await sheetAccess(id(sheetId), "decide");
  if (!access.ok) return access;
  const done = await openAgain(access);
  if (done.ok) refresh(access.school.id);
  return done;
}

export async function publishSheet(sheetId: string): Promise<Done> {
  const access = await sheetAccess(id(sheetId), "decide");
  if (!access.ok) return access;
  const done = await publish(access);
  if (done.ok) refresh(access.school.id);
  return done;
}

/** Publishes the approved classes the administrator was shown, one after the other. One that can't be is named; the rest go ahead. */
export async function publishSheets(sheetIds: string[]): Promise<Done> {
  const ids = z.array(z.string().max(60)).max(200).safeParse(sheetIds);
  if (!ids.success) return { ok: false, message: UNREADABLE };
  const failed: string[] = [];
  for (const one of ids.data) {
    const access = await sheetAccess(one, "decide");
    if (!access.ok) return access;
    const done = await publish(access);
    if (!done.ok) failed.push(`${access.className}: ${done.message}`);
    refresh(access.school.id);
  }
  return failed.length > 0 ? { ok: false, message: failed.join(" ") } : { ok: true };
}

export async function lookAtChange(sheetId: string, change: SentCorrection): Promise<{ ok: true; plan: CorrectionPlan } | { ok: false; message: string }> {
  const access = await sheetAccess(id(sheetId), "decide");
  if (!access.ok) return access;
  const sent = correctionSchema.safeParse(change);
  return sent.success ? lookAtCorrection(access, sent.data) : { ok: false, message: "One of those marks is out of range." };
}

export async function correctMark(sheetId: string, change: SentCorrection, others: number): Promise<Done> {
  const access = await sheetAccess(id(sheetId), "decide");
  if (!access.ok) return access;
  const sent = correctionSchema.safeParse(change);
  if (!sent.success) return { ok: false, message: UNREADABLE };
  const done = await correctResult(access, sent.data, Number(others));
  if (done.ok) refresh(access.school.id);
  return done.ok ? { ok: true } : done;
}

export async function saveMarking(schoolId: string, schemes: ResultScheme[]): Promise<SaveSchemes> {
  const access = await schoolAccess(id(schoolId), "admin");
  if (!access.ok) return access;
  const done = await saveSchemes(access, schemes);
  if (done.ok) refresh(access.school.id);
  return done;
}
