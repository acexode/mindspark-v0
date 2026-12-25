"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MAX_ADMISSION, MAX_NAME } from "@/lib/domain/school-lists/names";
import { listAccess, studentAccess, type Outcome } from "@/lib/server/school-lists/access";
import { addNames, MAX_AT_ONCE } from "@/lib/server/school-lists/add";
import { removeLinked } from "@/lib/server/school-lists/parents";
import * as moves from "@/lib/server/school-lists/moves";
import * as slips from "@/lib/server/school-lists/slips";

/**
 * Everything the class-list screens can ask for. An administrator may do all of it; a class teacher only the log-in help,
 * for their own class. Each checks who is asking and looks every other id up through that school.
 */
const id = z.string().min(1).max(80);
const ids = (max: number) => z.array(id).max(max);
const BAD = { ok: false, message: "Something in that wasn't right. Open the page again and try once more." } as const;
const ADMINS_ONLY = { ok: false, message: "Only an administrator of the school can do that." } as const;

function refresh<T extends Outcome>(result: T): T {
  if (result.ok) {
    revalidatePath("/school", "layout");
    revalidatePath("/teach", "layout");
  }
  return result;
}

const rowsSchema = z.array(z.object({ name: z.string().max(MAX_NAME * 2), classId: id, admissionNo: z.string().max(MAX_ADMISSION) })).min(1).max(MAX_AT_ONCE);

export async function addToList(schoolId: string, rows: unknown): Promise<Outcome<{ ids: string[] }>> {
  const access = await listAccess(schoolId);
  if (!access.ok) return access;
  if (!access.staff.admin) return ADMINS_ONLY;
  const read = rowsSchema.safeParse(rows);
  return read.success ? refresh(await addNames(access, read.data)) : BAD;
}

/* ------------------------------------------------ log-ins */

export async function startSlips(schoolId: string, count: unknown, told: unknown): Promise<Outcome> {
  const access = await listAccess(schoolId);
  if (!access.ok) return access;
  const n = z.number().int().min(1).max(5000).safeParse(count);
  return n.success ? slips.startSlips(access, n.data, told === true) : BAD;
}

/** The next few. No refresh: the page asking is in the middle of its list. */
export async function makeSlips(schoolId: string, studentIds: unknown, again: unknown): Promise<Outcome<{ results: slips.SlipResult[] }>> {
  const access = await listAccess(schoolId);
  if (!access.ok) return access;
  const read = ids(slips.SLIPS_AT_ONCE).safeParse(studentIds);
  return read.success ? slips.makeSlips(access, read.data, again === true) : BAD;
}

export async function giveNewPassword(schoolId: string, studentId: string) {
  const access = await studentAccess(schoolId, studentId);
  return access.ok ? slips.giveNewPassword(access, access.student) : access;
}

export async function makeParentCode(schoolId: string, studentId: string) {
  const access = await studentAccess(schoolId, studentId);
  return access.ok ? slips.parentCode(access, access.student) : access;
}

export async function makeLinkCode(schoolId: string, studentId: string) {
  const access = await studentAccess(schoolId, studentId);
  return access.ok ? slips.linkCode(access, access.student) : access;
}

/* ------------------------------------------------ changes to a name: administrators only */

async function changing(schoolId: string, studentId: string) {
  const access = await studentAccess(schoolId, studentId);
  return access.ok && !access.staff.admin ? ADMINS_ONLY : access;
}

/** Undoes a parent's code that went to the wrong person. */
export async function removeParent(schoolId: string, studentId: string, adultId: unknown): Promise<Outcome> {
  const access = await changing(schoolId, studentId);
  if (!access.ok) return access;
  const read = id.safeParse(adultId);
  return read.success ? refresh(await removeLinked(access, access.student, read.data)) : BAD;
}

export async function correctStudent(schoolId: string, studentId: string, name: unknown, admissionNo: unknown): Promise<Outcome> {
  const access = await changing(schoolId, studentId);
  if (!access.ok) return access;
  const read = z.object({ name: z.string().max(MAX_NAME * 2), admissionNo: z.string().max(MAX_ADMISSION) }).safeParse({ name, admissionNo });
  return read.success ? refresh(await moves.correctStudent(access, access.student, read.data.name, read.data.admissionNo)) : BAD;
}

export async function moveStudent(schoolId: string, studentId: string, classId: string): Promise<Outcome> {
  const access = await changing(schoolId, studentId);
  return access.ok ? refresh(await moves.moveStudent(access, access.student, String(classId))) : access;
}

export async function markLeft(schoolId: string, studentId: string): Promise<Outcome> {
  const access = await changing(schoolId, studentId);
  return access.ok ? refresh(await moves.markLeft(access, access.student)) : access;
}

export async function bringBack(schoolId: string, studentId: string, classId: string): Promise<Outcome> {
  const access = await changing(schoolId, studentId);
  return access.ok ? refresh(await moves.bringBack(access, access.student, String(classId))) : access;
}

/** The page of a name that is gone can't be refreshed, so the button goes to the list itself. */
export async function takeOff(schoolId: string, studentId: string): Promise<Outcome> {
  const access = await changing(schoolId, studentId);
  return access.ok ? moves.takeOff(access, access.student) : access;
}

const movesSchema = z
  .array(z.object({ from: id, to: z.discriminatedUnion("kind", [z.object({ kind: z.literal("class"), id }), z.object({ kind: z.literal("leave") }), z.object({ kind: z.literal("make") }), z.object({ kind: z.literal("stay") })]), repeat: ids(1000), leave: ids(1000) }))
  .min(1)
  .max(300);

export async function moveEveryoneUp(schoolId: string, plan: unknown, seen: unknown): Promise<Outcome<{ moved: number; left: number }>> {
  const access = await listAccess(schoolId);
  if (!access.ok) return access;
  if (!access.staff.admin) return ADMINS_ONLY;
  const read = movesSchema.safeParse(plan);
  return read.success && typeof seen === "string" ? refresh(await moves.moveEveryoneUp(access, read.data, seen)) : BAD;
}
