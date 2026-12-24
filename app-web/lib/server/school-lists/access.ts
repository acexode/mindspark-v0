import "server-only";
import { notFound } from "next/navigation";
import { getCountry } from "@/lib/content/countries";
import type { Country } from "@/lib/content/country-schema";
import type { Adult } from "@/lib/domain/adults/types";
import { inSchoolOrder, schoolClassName } from "@/lib/domain/schools/names";
import { maySee, type Viewer } from "@/lib/domain/schools/sight";
import type { SchoolClass, SchoolStudent } from "@/lib/domain/schools/types";
import { adultAccess, sendAway } from "@/lib/server/adults/access";
import { requireSchool, schoolAccess, type SchoolAccess, type SchoolPass } from "@/lib/server/schools/access";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { forSchool, workplacesOf } from "@/lib/server/schools/repo";

/**
 * Who may work with a class list: an administrator with every class, a class teacher with their own. Both rest on
 * lib/domain/schools/sight.ts, and nobody can before the school is approved, because until then it holds no students.
 */
type Refused = Extract<SchoolAccess, { ok: false }>;
export type SchoolViewer = Omit<Viewer, "classes"> & { classes: SchoolClass[] };
export interface ListPass extends SchoolPass {
  viewer: SchoolViewer;
  /** The classes whose lists this person may work with. */
  classes: SchoolClass[];
}

const NOT_FOUND: Refused = { ok: false, reason: "not-found", message: "That page can't be found." };
const WAITING: Refused = { ok: false, reason: "waiting", message: "You can do this as soon as we've phoned the school and approved it." };

export async function viewerOf(pass: SchoolPass): Promise<SchoolViewer> {
  const [teaching, classes] = await Promise.all([pass.repo.teaching({ staffId: pass.staff.id }), pass.repo.classes()]);
  return { staff: pass.staff, teaching, classes: inSchoolOrder(classes, levelIds(getCountry(pass.school.country))) };
}

/** With `classId`, that class only; without, whatever this person has. Someone with no list at all is told there is no such page. */
export async function listAccess(schoolId: string, classId?: string): Promise<ListPass | Refused> {
  const access = await schoolAccess(schoolId);
  if (!access.ok) return access;
  const viewer = await viewerOf(access);
  const classes = viewer.classes.filter((c) => maySee(viewer, "list", { classId: c.id }) && (!classId || c.id === classId));
  if (!access.staff.admin && classes.length === 0) return NOT_FOUND;
  if (classId && classes.length === 0) return NOT_FOUND;
  return access.school.status === "approved" ? { ...access, viewer, classes } : WAITING;
}

/** One student of a list this person may work with. Someone who has left is in no class, so only an administrator finds them. */
export async function studentAccess(schoolId: string, studentId: string): Promise<(ListPass & { student: SchoolStudent }) | Refused> {
  const access = await listAccess(schoolId);
  if (!access.ok) return access;
  const student = await access.repo.studentById(studentId);
  const allowed = student && (student.classId ? maySee(access.viewer, "list", { classId: student.classId }) : access.staff.admin);
  return allowed ? { ...access, student } : NOT_FOUND;
}

/** For the administrators' own pages. */
export async function requireList(schoolId: string): Promise<ListPass> {
  const pass = await requireSchool(schoolId, "admin-approved");
  const viewer = await viewerOf(pass);
  return { ...pass, viewer, classes: viewer.classes };
}

/* ------------------------------------------------ the class teacher's own page */

/** The classes someone is the class teacher of, across every approved school they work at. */
export async function ownClasses(adultId: string): Promise<Array<{ schoolId: string; schoolName: string; id: string; name: string }>> {
  if (!schoolsAvailable()) return [];
  const work = (await workplacesOf(adultId)).filter((w) => w.school.status === "approved");
  const all = await Promise.all(
    work.map(async ({ school, staff }) => {
      const country = getCountry(school.country);
      const mine = (await forSchool(school.id).classes()).filter((c) => c.classTeacherId === staff.id);
      return inSchoolOrder(mine, levelIds(country)).map((c) => ({ schoolId: school.id, schoolName: school.name, id: c.id, name: nameOfClass(country, c) }));
    }),
  );
  return all.flat();
}

/** The address holds only the class, so the school is looked for among those this person works at. */
export async function classTeacherAccess(classId: string): Promise<(ListPass & { klass: SchoolClass }) | Refused> {
  const adult = await adultAccess();
  if (!adult.ok) return adult;
  const own = (await ownClasses(adult.adult.id)).find((c) => c.id === classId);
  if (!own) return NOT_FOUND;
  const access = await listAccess(own.schoolId, classId);
  return access.ok ? { ...access, klass: access.classes[0]! } : access;
}

export async function requireOwnClass(classId: string): Promise<ListPass & { klass: SchoolClass }> {
  const access = await classTeacherAccess(classId);
  if (access.ok) return access;
  return access.reason === "not-found" || access.reason === "not-admin" || access.reason === "waiting" ? notFound() : sendAway(access.reason);
}

/* ------------------------------------------------ small shared things */

export const levelIds = (country: Country): string[] => country.classes.map((c) => c.id);
export const levelName = (country: Country, level: string): string => country.classes.find((c) => c.id === level)?.name ?? level;
export const nameOfClass = (country: Country, c: Pick<SchoolClass, "level" | "arm">): string => schoolClassName(levelName(country, c.level), c.arm);
export const actorOf = (pass: { adult: Adult; staff: { name: string } }) => ({ id: pass.adult.id, name: pass.staff.name });

export type Outcome<T = object> = ({ ok: true } & T) | { ok: false; message: string };
export const no = (message: string) => ({ ok: false, message }) as const;
