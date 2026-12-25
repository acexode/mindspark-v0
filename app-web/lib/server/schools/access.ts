import "server-only";
import { notFound } from "next/navigation";
import type { Adult } from "@/lib/domain/adults/types";
import type { School, Staff } from "@/lib/domain/schools/types";
import { adultAccess, sendAway, type AdultAccess } from "@/lib/server/adults/access";
import { schoolsAvailable } from "./available";
import { forSchool, type SchoolRepo } from "./repo";

/**
 * The one way into a school. Checked first in every school page, action and route, with the school's id from the address.
 *
 * - "staff": anyone who works there now. What they may see from there is `maySee` (lib/domain/schools/sight.ts).
 * - "admin": an administrator. A school still waiting for its phone call can be set up, but not peopled.
 * - "admin-approved": an administrator of an approved school: needed for anything that invites staff or holds students.
 *
 * Someone who doesn't work there is told the school can't be found, as is someone asking for a school that isn't there.
 */
export type SchoolNeed = "staff" | "admin" | "admin-approved";

export interface SchoolPass {
  ok: true;
  adult: Adult;
  school: School;
  staff: Staff;
  /** Everything this school keeps, and nothing of any other's. */
  repo: SchoolRepo;
}
export type SchoolAccess = SchoolPass | { ok: false; reason: Extract<AdultAccess, { ok: false }>["reason"] | "not-found" | "not-admin" | "waiting"; message: string };

const NOT_FOUND = { ok: false, reason: "not-found", message: "That page can't be found." } as const;

export async function schoolAccess(schoolId: string, need: SchoolNeed = "staff"): Promise<SchoolAccess> {
  if (!schoolsAvailable()) return NOT_FOUND;
  const access = await adultAccess();
  if (!access.ok) return access;
  const repo = forSchool(schoolId);
  const [school, staff] = await Promise.all([repo.school(), repo.staffByProfile(access.adult.id)]);
  if (!school || !staff || staff.leftAt || school.status === "closed" || school.status === "refused") return NOT_FOUND;
  if (need !== "staff" && !staff.admin) return { ok: false, reason: "not-admin", message: "Only an administrator of the school can do that." };
  if (need === "admin-approved" && school.status !== "approved") return { ok: false, reason: "waiting", message: "You can do this as soon as we've phoned the school and approved it." };
  return { ok: true, adult: access.adult, school, staff, repo };
}

/** For pages. A member of staff who isn't an administrator, or a school still waiting, sees "not found": the menu never offers it. */
export async function requireSchool(schoolId: string, need: SchoolNeed = "staff"): Promise<SchoolPass> {
  const access = await schoolAccess(schoolId, need);
  if (access.ok) return access;
  if (access.reason === "not-found" || access.reason === "not-admin" || access.reason === "waiting") return notFound();
  return sendAway(access.reason);
}
