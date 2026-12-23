import "server-only";
import type { Teacher } from "@/lib/domain/classes/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { currentAccount } from "@/lib/server/auth";
import { readProfileById } from "@/lib/server/profile/store";
import { classRepo } from "./store";

export type TeacherAccess = { ok: true; teacher: Teacher } | { ok: false; reason: "signed-out" | "student"; message: string };

/** Checked first in every teacher page, action and route. */
export async function teacherAccess(): Promise<TeacherAccess> {
  const account = await currentAccount();
  if (!account) return { ok: false, reason: "signed-out", message: "Log in with your teacher account first." };
  if (account.role !== "teacher") return { ok: false, reason: "student", message: "This page is for teachers." };
  const teacher = await classRepo().getTeacher(account.profileId);
  // The account is what makes someone a teacher. Without their details they are asked to agree to the notice again, which writes them.
  return { ok: true, teacher: teacher ?? { id: account.profileId, name: account.name, consent: { at: account.createdAt, noticeVersion: "" }, createdAt: account.createdAt } };
}

export type ClassStudentAccess =
  | { ok: true; profileId: string; profile: StudentProfile }
  | { ok: false; reason: "no-account" | "teacher" | "not-onboarded"; message: string };

/** Classes need an account: marks must belong to someone who can log back in, and one browser may be shared. */
export async function classStudentAccess(): Promise<ClassStudentAccess> {
  const account = await currentAccount();
  if (!account) return { ok: false, reason: "no-account", message: "Sign up or log in to join a class." };
  if (account.role === "teacher") return { ok: false, reason: "teacher", message: "Teachers can't join a class as a student." };
  const profile = await readProfileById(account.profileId);
  if (!profile?.onboarded) return { ok: false, reason: "not-onboarded", message: "Finish setting up your account first." };
  return { ok: true, profileId: account.profileId, profile };
}
