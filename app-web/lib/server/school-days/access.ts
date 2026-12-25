import "server-only";
import { notFound } from "next/navigation";
import { maySee } from "@/lib/domain/schools/sight";
import type { SchoolClass } from "@/lib/domain/schools/types";
import { schoolAccess, type SchoolAccess, type SchoolPass } from "@/lib/server/schools/access";
import { viewerOf } from "@/lib/server/school-lists/access";

/** One class's register: its class teacher, or any administrator, of an approved school. A class of another school is not found. */
export type RegisterPass = SchoolPass & { klass: SchoolClass };
type Refused = Extract<SchoolAccess, { ok: false }>;

const NOT_FOUND: Refused = { ok: false, reason: "not-found", message: "That page can't be found." };

export async function registerAccess(schoolId: string, classId: string): Promise<RegisterPass | Refused> {
  const access = await schoolAccess(schoolId);
  if (!access.ok) return access;
  const viewer = await viewerOf(access);
  const klass = viewer.classes.find((c) => c.id === classId);
  if (!klass || !maySee(viewer, "register", { classId: klass.id })) return NOT_FOUND;
  return access.school.status === "approved" ? { ...access, klass } : { ok: false, reason: "waiting", message: "You can do this as soon as we've phoned the school and approved it." };
}

/** For the administrators' pages, which have already asked `requireSchool`: any class of their school. */
export async function registerOf(pass: SchoolPass, classId: string): Promise<RegisterPass> {
  const klass = await pass.repo.classById(classId);
  return klass ? { ...pass, klass } : notFound();
}
