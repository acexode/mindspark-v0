import { eq, or, and, isNull, isNotNull } from "drizzle-orm";
import { getDb, inTransaction } from "@/lib/server/db/client";
import { accessLog, guardians, inviteCodes, schoolNoticeReads, schoolStaff, schoolStudents } from "@/lib/server/db/schema";
import type { ProfileEraser } from "@/lib/server/erasure/types";
import { schoolsAvailable } from "./available";

/**
 * Someone deleting their account (docs/schools-design.md §7). Their link to every school and to each other goes. The school
 * keeps its own records: the name on the class list and the staff list, and its record of what was done, no longer pointing
 * at anyone. "Start again" leaves all of this alone: it clears learning, not who a student's school or parents are.
 */
export const schoolLinksEraser: ProfileEraser = {
  name: "school-links",
  holdsWhat: "which schools a person works at or learns at, whose parent or child they are, their one-use codes, what was done to their account, and which school notices they opened",
  tables: ["school_staff", "school_students", "guardians", "invite_codes", "access_log", "school_notice_reads"],
  erase: async (id) => {
    if (!schoolsAvailable()) return;
    await inTransaction(async () => {
      const db = await getDb();
      const now = new Date().toISOString();
      await db.update(schoolStaff).set({ leftAt: now }).where(and(eq(schoolStaff.profileId, id), isNull(schoolStaff.leftAt)));
      await db.update(schoolStaff).set({ profileId: null, admin: false }).where(eq(schoolStaff.profileId, id));
      await db.update(schoolStudents).set({ profileId: null, agreedAt: null, madeBySchool: false }).where(eq(schoolStudents.profileId, id));
      await db.delete(guardians).where(or(eq(guardians.adultId, id), eq(guardians.childId, id)));
      await db.delete(inviteCodes).where(or(eq(inviteCodes.childId, id), eq(inviteCodes.createdBy, id)));
      await db.delete(schoolNoticeReads).where(eq(schoolNoticeReads.profileId, id));
      await db.delete(accessLog).where(and(eq(accessLog.aboutId, id), isNull(accessLog.schoolId)));
      await db.update(accessLog).set({ aboutId: null }).where(and(eq(accessLog.aboutId, id), isNotNull(accessLog.schoolId)));
      await db.update(accessLog).set({ actorId: "" }).where(eq(accessLog.actorId, id));
    });
  },
  holds: async (id) => {
    if (!schoolsAvailable()) return false;
    const db = await getDb();
    const found = await Promise.all([
      db.select({ x: schoolStaff.id }).from(schoolStaff).where(eq(schoolStaff.profileId, id)).limit(1),
      db.select({ x: schoolStudents.id }).from(schoolStudents).where(eq(schoolStudents.profileId, id)).limit(1),
      db.select({ x: guardians.childId }).from(guardians).where(or(eq(guardians.adultId, id), eq(guardians.childId, id))).limit(1),
      db.select({ x: inviteCodes.id }).from(inviteCodes).where(or(eq(inviteCodes.childId, id), eq(inviteCodes.createdBy, id))).limit(1),
      db.select({ x: accessLog.id }).from(accessLog).where(or(eq(accessLog.aboutId, id), eq(accessLog.actorId, id))).limit(1),
      db.select({ x: schoolNoticeReads.noticeId }).from(schoolNoticeReads).where(eq(schoolNoticeReads.profileId, id)).limit(1),
    ]);
    return found.some((rows) => rows.length > 0);
  },
};
