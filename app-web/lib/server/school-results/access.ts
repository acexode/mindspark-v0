import "server-only";
import { notFound } from "next/navigation";
import type { ResultSheet } from "@/lib/domain/school-results/types";
import { maySee, type SightTarget } from "@/lib/domain/schools/sight";
import type { SchoolClass } from "@/lib/domain/schools/types";
import { adultAccess, sendAway } from "@/lib/server/adults/access";
import { viewerOf, type SchoolViewer } from "@/lib/server/school-lists/access";
import { schoolAccess, type SchoolAccess, type SchoolPass } from "@/lib/server/schools/access";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { forSchool, workplacesOf } from "@/lib/server/schools/repo";
import { classNameIn } from "@/lib/server/schools/view";

/**
 * The one way into a class's results for a term, for its pages and actions. What anyone may do there rests on
 * lib/domain/schools/sight.ts:
 * - "marks": one subject's marks, so `subjectKey` is needed. Its teacher, the class teacher and administrators.
 * - "results": the whole sheet, comments and finished cards. The class teacher and administrators.
 * - "decide": approving, publishing and correcting. Administrators.
 *
 * The address holds only the sheet, so it is looked for at the schools this person works at now. A sheet somewhere else is
 * "not found", as is one they may not see.
 */
export type SheetNeed = "marks" | "results" | "decide";

export interface SheetPass extends SchoolPass {
  viewer: SchoolViewer;
  sheet: ResultSheet;
  klass: SchoolClass;
  className: string;
}
type Refusal = Extract<SchoolAccess, { ok: false }>;
export type SheetAccess = SheetPass | Refusal;

const NOT_FOUND: Refusal = { ok: false, reason: "not-found", message: "That page can't be found." };

function allowed(viewer: SchoolViewer, need: SheetNeed, target: SightTarget): boolean {
  if (need === "decide") return viewer.staff.admin && maySee(viewer, "results", target);
  if (need === "marks") return Boolean(target.subjectKey) && maySee(viewer, "marks", target);
  return maySee(viewer, "results", target);
}

export async function sheetAccess(sheetId: string, need: SheetNeed, subjectKey?: string): Promise<SheetAccess> {
  if (!schoolsAvailable()) return NOT_FOUND;
  const access = await adultAccess();
  if (!access.ok) return access;
  for (const { school } of await workplacesOf(access.adult.id)) {
    const sheet = school.status === "approved" ? await forSchool(school.id).sheetById(sheetId) : null;
    if (!sheet) continue;
    const pass = await schoolAccess(school.id);
    if (!pass.ok) return pass;
    const [viewer, klass] = await Promise.all([viewerOf(pass), pass.repo.classById(sheet.classId)]);
    if (!klass || !allowed(viewer, need, { classId: klass.id, subjectKey })) return NOT_FOUND;
    return { ...pass, viewer, sheet, klass, className: classNameIn(pass.school, klass) };
  }
  return NOT_FOUND;
}

/** For pages. `schoolId`: the school in the address, when there is one; a sheet of another school is not found there. */
export async function requireSheet(sheetId: string, need: SheetNeed, { subjectKey, schoolId }: { subjectKey?: string; schoolId?: string } = {}): Promise<SheetPass> {
  const access = await sheetAccess(sheetId, need, subjectKey);
  if (access.ok) return schoolId && access.school.id !== schoolId ? notFound() : access;
  if (access.reason === "not-found" || access.reason === "not-admin" || access.reason === "waiting") return notFound();
  return sendAway(access.reason);
}
