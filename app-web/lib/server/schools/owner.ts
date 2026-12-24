import "server-only";
import { and, count, countDistinct, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { SchoolStatus } from "@/lib/domain/schools/types";
import type { School } from "@/lib/domain/schools/types";
import { getDb } from "@/lib/server/db/client";
import { accessLog, evidenceEvents, schoolClasses, schoolStaff, schoolStudents } from "@/lib/server/db/schema";
import { record } from "./log";
import { allOrNothing, lockSchool, Refused, type Outcome } from "./outcome";
import { decideSchool, forSchool, schoolsByStatus } from "./repo";

/** For the owner's page, after `ownerAccess`. Numbers and the names of those who signed schools up; nothing about any student. */
export interface SchoolCounts {
  staff: number;
  classes: number;
  students: number;
  /** Students on a list now who answered or finished something in the last 30 days: what paying will be worked out from. */
  active: number;
}
export interface OwnersSchool extends SchoolCounts {
  school: School;
  by: { name: string; said: string } | null;
  /** Other schools with the same name or phone number, which may be the same one signed up twice. */
  alike: string[];
}

export const ACTIVE_DAYS = 30;

async function countsOf(ids: string[], now: number): Promise<Map<string, SchoolCounts>> {
  const counts = new Map<string, SchoolCounts>(ids.map((id) => [id, { staff: 0, classes: 0, students: 0, active: 0 }]));
  if (ids.length === 0) return counts;
  const db = await getDb();
  const since = new Date(now - ACTIVE_DAYS * 24 * 60 * 60 * 1000).toISOString();
  // The index on (profile, time) answers this for each student without reading their work.
  const worked = sql`exists (select 1 from ${evidenceEvents} where ${evidenceEvents.profileId} = ${schoolStudents.profileId} and ${gte(evidenceEvents.at, since)})`;
  const here = (table: typeof schoolStaff | typeof schoolStudents) => and(inArray(table.schoolId, ids), isNull(table.leftAt));
  const [staff, classes, students, active] = [
    await db.select({ id: schoolStaff.schoolId, n: count() }).from(schoolStaff).where(here(schoolStaff)).groupBy(schoolStaff.schoolId),
    await db.select({ id: schoolClasses.schoolId, n: count() }).from(schoolClasses).where(inArray(schoolClasses.schoolId, ids)).groupBy(schoolClasses.schoolId),
    await db.select({ id: schoolStudents.schoolId, n: count() }).from(schoolStudents).where(here(schoolStudents)).groupBy(schoolStudents.schoolId),
    await db.select({ id: schoolStudents.schoolId, n: countDistinct(schoolStudents.profileId) }).from(schoolStudents).where(and(here(schoolStudents), isNotNull(schoolStudents.profileId), worked)).groupBy(schoolStudents.schoolId),
  ];
  for (const [key, rows] of Object.entries({ staff, classes, students, active }) as Array<[keyof SchoolCounts, typeof staff]>) for (const { id, n } of rows) counts.get(id)![key] = n;
  return counts;
}

export async function ownersList(now = Date.now()): Promise<Record<Exclude<SchoolStatus, "closed">, OwnersSchool[]>> {
  const all = (await schoolsByStatus()).filter((s) => s.status !== "closed");
  const ids = all.map((s) => s.id);
  const signed = ids.length === 0 ? [] : await (await getDb()).select().from(accessLog).where(and(inArray(accessLog.schoolId, ids), eq(accessLog.action, "school-signed-up")));
  const counts = await countsOf(ids, now);
  const digits = (phone: string) => phone.replace(/\D/g, "").slice(-9);
  const lines = all.map((school): OwnersSchool => {
    const by = signed.find((r) => r.schoolId === school.id);
    const alike = all.filter((o) => o.id !== school.id && (o.name.toLowerCase() === school.name.toLowerCase() || digits(o.phone) === digits(school.phone))).map((o) => `${o.name}, ${o.town}`);
    return { school, by: by ? { name: by.actorName, said: by.said } : null, alike, ...counts.get(school.id)! };
  });
  const of = (status: SchoolStatus) => lines.filter((l) => l.school.status === status);
  return { waiting: of("waiting"), approved: of("approved"), refused: of("refused") };
}

/** The owner's answer after the phone call. One already approved stays approved: closing a working school is not a button. */
export function answerSchool(owner: { id: string; name: string }, schoolId: string, answer: "approved" | "refused"): Promise<Outcome> {
  return allOrNothing(async () => {
    await lockSchool(schoolId);
    const school = await forSchool(schoolId).school();
    if (!school || school.status === "approved" || school.status === "closed" || school.status === answer) throw new Refused("That school has been answered already. Reload the page.");
    await decideSchool(schoolId, answer, owner.id);
    await record({ action: "school-decided", said: answer === "approved" ? "Phoned the school and approved it" : "Did not approve the school", actor: { id: owner.id, name: "Mindspark" }, schoolId });
    return {};
  });
}

