import "server-only";
import type { ClassRoom, Teacher } from "@/lib/domain/classes/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { adultAccess, type AdultAccess } from "@/lib/server/adults/access";
import { currentAccount } from "@/lib/server/auth";
import { readProfileById } from "@/lib/server/profile/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { workplacesOf } from "@/lib/server/schools/repo";

/** `ownClasses`: a teacher from before schools, who may still make classes of their own. Everyone else gets theirs from their school. */
export type TeacherAccess = { ok: true; teacher: Teacher; ownClasses: boolean } | { ok: false; reason: Extract<AdultAccess, { ok: false }>["reason"] | "not-teaching"; message: string };

/**
 * Checked first in every teacher page, action and route. A teacher is someone who works at a school now, or whose own
 * classes date from before schools. Which classes are theirs is decided class by class (teacher.ts).
 */
export async function teacherAccess(): Promise<TeacherAccess> {
  const access = await adultAccess();
  if (!access.ok) return access;
  if (access.account.role === "teacher") return { ok: true, teacher: access.adult, ownClasses: true };
  const work = schoolsAvailable() ? (await workplacesOf(access.adult.id)).find(({ school }) => school.status === "approved" || school.status === "waiting") : undefined;
  if (!work) return { ok: false, reason: "not-teaching", message: "This page is for teachers." };
  return { ok: true, teacher: { ...access.adult, school: work.school.name }, ownClasses: false };
}

/** The school printed on a class's results: the one the class belongs to, or what a teacher typed for their own. */
export async function schoolOf(room: Pick<ClassRoom, "schoolId">, teacher: Teacher): Promise<string | undefined> {
  if (!room.schoolId) return teacher.school;
  return (await workplacesOf(teacher.id)).find(({ school }) => school.id === room.schoolId)?.school.name;
}

export type ClassStudentAccess =
  | { ok: true; profileId: string; profile: StudentProfile }
  | { ok: false; reason: "no-account" | "teacher" | "not-onboarded"; message: string };

/** Classes need an account: marks must belong to someone who can log back in, and one browser may be shared. */
export async function classStudentAccess(): Promise<ClassStudentAccess> {
  const account = await currentAccount();
  if (!account) return { ok: false, reason: "no-account", message: "Sign up or log in to join a class." };
  if (isAdultRole(account.role)) return { ok: false, reason: "teacher", message: "Teachers can't join a class as a student." };
  const profile = await readProfileById(account.profileId);
  if (!profile?.onboarded) return { ok: false, reason: "not-onboarded", message: "Finish setting up your account first." };
  return { ok: true, profileId: account.profileId, profile };
}
