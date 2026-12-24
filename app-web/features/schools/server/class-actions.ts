"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MAX_SUBJECTS } from "@/lib/domain/schools/subjects";
import { schoolAccess } from "@/lib/server/schools/access";
import * as classes from "@/lib/server/schools/classes";
import { markStep } from "@/lib/server/schools/found";
import type { ActionResult } from "./school-actions";

const str = (value: unknown) => (typeof value === "string" ? value.slice(0, 400) : "");
const idOr = (value: unknown) => str(value) || null;

/** The school's pages, and the teachers' whose classes may just have changed. */
function refresh<T extends { ok: boolean }>(schoolId: string, result: T): T {
  if (result.ok) {
    revalidatePath(`/school/${schoolId}`, "layout");
    revalidatePath("/teach", "layout");
  }
  return result;
}

export async function addClasses(schoolId: string, levels: string[], arms: string): Promise<{ ok: true; added: number } | { ok: false; message: string }> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const ticked = z.array(z.string().max(20)).max(30).safeParse(levels);
  return refresh(access.school.id, await classes.addClasses(access, ticked.success ? ticked.data : [], str(arms)));
}

export async function renameClass(schoolId: string, classId: string, arm: string): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  return access.ok ? refresh(access.school.id, await classes.renameClass(access, str(classId), str(arm))) : access;
}

export async function removeClass(schoolId: string, classId: string, testsSeen: number): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const gone = refresh(access.school.id, await classes.removeClass(access, str(classId), Number.isInteger(testsSeen) ? testsSeen : 0));
  return gone.ok ? redirect(`/school/${access.school.id}/classes`) : gone;
}

export async function setClassTeacher(schoolId: string, classId: string, staffId: string | null): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  return access.ok ? refresh(access.school.id, await classes.setClassTeacher(access, str(classId), idOr(staffId))) : access;
}

export async function setTeacher(schoolId: string, classId: string, subjectKey: string, staffId: string | null): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  return access.ok ? refresh(access.school.id, await classes.setTeacher(access, str(classId), str(subjectKey), idOr(staffId))) : access;
}

export async function addClassSubjects(schoolId: string, classId: string, keys: string[]): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const wanted = z.array(z.string().max(60)).max(MAX_SUBJECTS).safeParse(keys);
  return refresh(access.school.id, await classes.addClassSubjects(access, str(classId), wanted.success ? wanted.data : []));
}

export async function removeClassSubject(schoolId: string, classId: string, subjectKey: string): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  return access.ok ? refresh(access.school.id, await classes.removeClassSubject(access, str(classId), str(subjectKey))) : access;
}

const linesSchema = z
  .array(
    z.object({
      key: z.string().max(60).optional(),
      subjectId: z.string().max(80).optional(),
      name: z.string().max(120),
      taught: z.boolean(),
      levels: z.record(z.string().max(20), z.boolean()),
    }),
  )
  .max(200);

/** Saves the subjects table. `sure` once the person has seen which classes lose a teacher or tests. `setup` leaves that step done. */
export async function saveSubjects(schoolId: string, lines: unknown, { sure, setup }: { sure: boolean; setup: boolean }): Promise<classes.SaveSubjects> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const read = linesSchema.safeParse(lines);
  if (!read.success) return { ok: false, message: "That list couldn't be read. Reload the page and try again." };
  const saved = await classes.saveSubjects(access, read.data, sure === true);
  if (!saved.ok) return saved;
  if (setup === true) await markStep(access, "subjects", "done");
  refresh(access.school.id, saved);
  if (setup === true) redirect(`/school/${access.school.id}`);
  return saved;
}
