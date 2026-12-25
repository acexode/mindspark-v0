import { and, asc, count, desc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { School, SchoolClass, SchoolStatus, SchoolStudent, Staff, Teaching } from "@/lib/domain/schools/types";
import { getDb } from "@/lib/server/db/client";
import { isUniqueViolation } from "@/lib/server/db/errors";
import { accessLog, inviteCodes, schoolClasses, schoolRegisters, schoolReportCards, schoolResultSheets, schools, schoolScores, schoolStaff, schoolStudents, schoolTeaching } from "@/lib/server/db/schema";
import { recordsOf } from "./repo-records";
import { toClass, toInvite, toLog, toSchool, toStaff, toStudent, toTeaching } from "./rows";

/**
 * Everything one school keeps. `forSchool(id)` is the only way to read or change it, and every query below goes through
 * `mine()`, which adds the school: an id from another school finds nothing and changes nothing. Hold on to one made by
 * lib/server/schools/access.ts, which checks who is asking; never make one from an id a browser sent.
 *
 * Several changes that belong together: wrap them in `inTransaction` (lib/server/db/client.ts).
 * tests: isolation.test.ts runs every method here against a second school's ids. Add a method, add it there.
 */
type Patch<T> = Partial<Omit<T, "id" | "schoolId" | "createdAt">>;
export type Taken = "taken";

async function orTaken<T>(work: Promise<T>): Promise<T | Taken> {
  try {
    return await work;
  } catch (error) {
    if (isUniqueViolation(error)) return "taken";
    throw error;
  }
}

export function forSchool(schoolId: string) {
  const mine = (table: PgTable & { schoolId: PgColumn }, ...rest: Array<SQL | undefined>) => and(eq(table.schoolId, schoolId), ...rest);

  const repo = {
    schoolId,

    /* ---- the school */
    school: async (): Promise<School | null> => {
      const [row] = await (await getDb()).select().from(schools).where(eq(schools.id, schoolId));
      return row ? toSchool(row) : null;
    },
    changeSchool: async (patch: Partial<Pick<School, "name" | "region" | "town" | "phone" | "subjects" | "calendar" | "schemes" | "logo" | "letterhead" | "setup">>): Promise<void> => {
      await (await getDb()).update(schools).set(patch).where(eq(schools.id, schoolId));
    },

    /* ---- staff */
    staff: async (options: { left?: boolean } = {}): Promise<Staff[]> =>
      (
        await (await getDb())
          .select()
          .from(schoolStaff)
          .where(mine(schoolStaff, options.left ? undefined : isNull(schoolStaff.leftAt)))
          .orderBy(asc(schoolStaff.name))
      ).map(toStaff),
    staffById: async (id: string): Promise<Staff | null> => {
      const [row] = await (await getDb()).select().from(schoolStaff).where(mine(schoolStaff, eq(schoolStaff.id, id)));
      return row ? toStaff(row) : null;
    },
    staffByProfile: async (profileId: string): Promise<Staff | null> => {
      const [row] = await (await getDb()).select().from(schoolStaff).where(mine(schoolStaff, eq(schoolStaff.profileId, profileId)));
      return row ? toStaff(row) : null;
    },
    /** Adds someone, or brings back someone who had left. */
    addStaff: async (person: { profileId: string; name: string; admin: boolean }): Promise<Staff> => {
      const [row] = await (await getDb())
        .insert(schoolStaff)
        .values({ id: crypto.randomUUID(), schoolId, ...person })
        .onConflictDoUpdate({ target: [schoolStaff.schoolId, schoolStaff.profileId], set: { name: person.name, admin: person.admin, leftAt: null } })
        .returning();
      return toStaff(row!);
    },
    changeStaff: async (id: string, patch: Patch<Staff>): Promise<boolean> =>
      (await (await getDb()).update(schoolStaff).set(patch).where(mine(schoolStaff, eq(schoolStaff.id, id))).returning({ id: schoolStaff.id })).length > 0,

    /* ---- classes */
    classes: async (): Promise<SchoolClass[]> => (await (await getDb()).select().from(schoolClasses).where(mine(schoolClasses))).map(toClass),
    classById: async (id: string): Promise<SchoolClass | null> => {
      const [row] = await (await getDb()).select().from(schoolClasses).where(mine(schoolClasses, eq(schoolClasses.id, id)));
      return row ? toClass(row) : null;
    },
    /** "taken" when the school already has a class of that name. */
    addClass: async (input: { level: string; arm: string }): Promise<SchoolClass | Taken> => {
      const made = await orTaken((await getDb()).insert(schoolClasses).values({ id: crypto.randomUUID(), schoolId, ...input }).returning());
      return made === "taken" ? made : toClass(made[0]!);
    },
    changeClass: async (id: string, patch: Patch<SchoolClass>): Promise<boolean | Taken> => {
      const done = await orTaken((await getDb()).update(schoolClasses).set(patch).where(mine(schoolClasses, eq(schoolClasses.id, id))).returning({ id: schoolClasses.id }));
      return done === "taken" ? done : done.length > 0;
    },
    /** Whether a class or student has marks, a comment, a finished card or a register to their name. The database won't delete one that does. */
    hasRecords: async ({ classId, studentId }: { classId: string; studentId?: undefined } | { studentId: string; classId?: undefined }): Promise<boolean> => {
      const db = await getDb();
      const sheets = db.select({ id: schoolResultSheets.id }).from(schoolResultSheets).where(mine(schoolResultSheets, classId ? eq(schoolResultSheets.classId, classId) : undefined));
      const found = await Promise.all([
        db.select({ x: schoolScores.sheetId }).from(schoolScores).where(mine(schoolScores, studentId ? eq(schoolScores.studentId, studentId) : inArray(schoolScores.sheetId, sheets))).limit(1),
        db.select({ x: schoolReportCards.sheetId }).from(schoolReportCards).where(mine(schoolReportCards, studentId ? eq(schoolReportCards.studentId, studentId) : inArray(schoolReportCards.sheetId, sheets))).limit(1),
        db.select({ x: schoolRegisters.day }).from(schoolRegisters).where(mine(schoolRegisters, studentId ? sql`jsonb_exists(${schoolRegisters.marks}, ${studentId})` : eq(schoolRegisters.classId, classId!))).limit(1),
      ]);
      return found.some((rows) => rows.length > 0);
    },
    /** False while it still has students or records (hasRecords). Its tests must be dealt with first (rooms.ts). */
    removeClass: async (id: string): Promise<boolean> => {
      const db = await getDb();
      const [row] = await db.select({ n: count() }).from(schoolStudents).where(mine(schoolStudents, eq(schoolStudents.classId, id)));
      if ((row?.n ?? 0) > 0 || (await repo.hasRecords({ classId: id }))) return false;
      await db.delete(schoolResultSheets).where(mine(schoolResultSheets, eq(schoolResultSheets.classId, id))); // opened, but nothing in them
      return (await db.delete(schoolClasses).where(mine(schoolClasses, eq(schoolClasses.id, id))).returning({ id: schoolClasses.id })).length > 0;
    },

    /* ---- who teaches what */
    teaching: async (options: { classId?: string; staffId?: string } = {}): Promise<Teaching[]> =>
      (
        await (await getDb())
          .select()
          .from(schoolTeaching)
          .where(mine(schoolTeaching, options.classId ? eq(schoolTeaching.classId, options.classId) : undefined, options.staffId ? eq(schoolTeaching.staffId, options.staffId) : undefined))
          .orderBy(asc(schoolTeaching.createdAt), asc(schoolTeaching.id))
      ).map(toTeaching),
    /** Sets who teaches a subject to a class, adding the subject to the class if it was not there. */
    setTeaching: async (input: { classId: string; subjectKey: string; staffId: string | null }): Promise<Teaching> => {
      const [row] = await (await getDb())
        .insert(schoolTeaching)
        .values({ id: crypto.randomUUID(), schoolId, ...input })
        .onConflictDoUpdate({ target: [schoolTeaching.classId, schoolTeaching.subjectKey], set: { staffId: input.staffId }, setWhere: eq(schoolTeaching.schoolId, schoolId) })
        .returning();
      return toTeaching(row!);
    },
    /** Adds subjects to classes with nobody teaching them. One a class already takes is left as it is. */
    addTeaching: async (rows: ReadonlyArray<{ classId: string; subjectKey: string }>): Promise<void> => {
      if (rows.length === 0) return;
      await (await getDb()).insert(schoolTeaching).values(rows.map((r) => ({ id: crypto.randomUUID(), schoolId, staffId: null, ...r }))).onConflictDoNothing();
    },
    changeTeaching: async (id: string, patch: Pick<Teaching, "roomId">): Promise<void> => {
      await (await getDb()).update(schoolTeaching).set(patch).where(mine(schoolTeaching, eq(schoolTeaching.id, id)));
    },
    removeTeaching: async (id: string): Promise<void> => {
      await (await getDb()).delete(schoolTeaching).where(mine(schoolTeaching, eq(schoolTeaching.id, id)));
    },

    /* ---- the class lists */
    students: async (options: { classId?: string; left?: boolean } = {}): Promise<SchoolStudent[]> =>
      (
        await (await getDb())
          .select()
          .from(schoolStudents)
          .where(mine(schoolStudents, options.classId ? eq(schoolStudents.classId, options.classId) : undefined, options.left ? undefined : isNull(schoolStudents.leftAt)))
          .orderBy(asc(schoolStudents.name), asc(schoolStudents.id))
      ).map(toStudent),
    studentById: async (id: string): Promise<SchoolStudent | null> => {
      const [row] = await (await getDb()).select().from(schoolStudents).where(mine(schoolStudents, eq(schoolStudents.id, id)));
      return row ? toStudent(row) : null;
    },
    /** "taken" when an admission number is already on a list; nothing is added. */
    addStudents: async (list: ReadonlyArray<{ classId: string; name: string; admissionNo: string | null }>): Promise<SchoolStudent[] | Taken> => {
      if (list.length === 0) return [];
      const made = await orTaken((await getDb()).insert(schoolStudents).values(list.map((s) => ({ id: crypto.randomUUID(), schoolId, ...s }))).returning());
      return made === "taken" ? made : made.map(toStudent);
    },
    changeStudent: async (id: string, patch: Patch<SchoolStudent>): Promise<boolean | Taken> => {
      const done = await orTaken((await getDb()).update(schoolStudents).set(patch).where(mine(schoolStudents, eq(schoolStudents.id, id))).returning({ id: schoolStudents.id }));
      return done === "taken" ? done : done.length > 0;
    },
    /** The same change to many at once: a class moving up. Says how many it reached. */
    changeStudents: async (ids: string[], patch: Pick<Patch<SchoolStudent>, "classId" | "leftAt" | "agreedAt">): Promise<number> =>
      ids.length === 0 ? 0 : (await (await getDb()).update(schoolStudents).set(patch).where(mine(schoolStudents, inArray(schoolStudents.id, ids))).returning({ id: schoolStudents.id })).length,
    /** Sets a new account aside for a name that has none. False when it has one already, so two people pressing the button at once can't make two. */
    claimStudent: async (id: string, profileId: string): Promise<boolean> =>
      (
        await (await getDb())
          .update(schoolStudents)
          .set({ profileId, madeBySchool: true, agreedAt: null })
          .where(mine(schoolStudents, eq(schoolStudents.id, id), isNull(schoolStudents.profileId), isNull(schoolStudents.leftAt)))
          .returning({ id: schoolStudents.id })
      ).length > 0,
    removeStudents: async (ids: string[]): Promise<void> => {
      if (ids.length > 0) await (await getDb()).delete(schoolStudents).where(mine(schoolStudents, inArray(schoolStudents.id, ids)));
    },

    /* ---- codes and the record */
    openInvites: async () =>
      (await (await getDb()).select().from(inviteCodes).where(mine(inviteCodes, isNull(inviteCodes.usedAt))).orderBy(desc(inviteCodes.createdAt))).map(toInvite),
    dropInvite: async (id: string): Promise<void> => {
      await (await getDb()).delete(inviteCodes).where(mine(inviteCodes, eq(inviteCodes.id, id)));
    },
    /** Every unused code printed on a student's slip, and their parent's: when a new slip is printed, or they leave. */
    dropSlipCodes: async (studentId: string, profileId: string | null): Promise<void> => {
      const theirs = and(eq(inviteCodes.kind, "student"), sql`${inviteCodes.grant}->>'studentId' = ${studentId}`);
      const parents = profileId ? and(eq(inviteCodes.kind, "guardian"), eq(inviteCodes.childId, profileId)) : undefined;
      await (await getDb()).delete(inviteCodes).where(mine(inviteCodes, isNull(inviteCodes.usedAt), parents ? or(theirs, parents) : theirs));
    },
    /** A parent's code from the slip still works after the student joins with their own account instead of the one made for them. */
    repointParentCodes: async (from: string, to: string): Promise<void> => {
      await (await getDb()).update(inviteCodes).set({ childId: to }).where(mine(inviteCodes, isNull(inviteCodes.usedAt), eq(inviteCodes.kind, "guardian"), eq(inviteCodes.childId, from)));
    },
    ...recordsOf(schoolId),
    log: async (limit = 200) => (await (await getDb()).select().from(accessLog).where(mine(accessLog)).orderBy(desc(accessLog.at)).limit(limit)).map(toLog),
  };
  return repo;
}
export type SchoolRepo = ReturnType<typeof forSchool>;

/* ------------------------------------------------ across schools: only for finding which ones a person belongs to, and for the owner */

export async function insertSchool(school: Pick<School, "name" | "country" | "region" | "town" | "phone">): Promise<School> {
  const [row] = await (await getDb()).insert(schools).values({ id: crypto.randomUUID(), ...school }).returning();
  return toSchool(row!);
}

/** Every school this person works at now, with their place in it. */
export async function workplacesOf(profileId: string): Promise<Array<{ school: School; staff: Staff }>> {
  const rows = await (await getDb())
    .select()
    .from(schoolStaff)
    .innerJoin(schools, eq(schools.id, schoolStaff.schoolId))
    .where(and(eq(schoolStaff.profileId, profileId), isNull(schoolStaff.leftAt)))
    .orderBy(asc(schools.name));
  return rows.map((r) => ({ school: toSchool(r.schools), staff: toStaff(r.school_staff) }));
}

/** The schools whose lists a student is on now. */
export async function placesOf(profileId: string): Promise<Array<{ school: School; student: SchoolStudent }>> {
  const rows = await (await getDb())
    .select()
    .from(schoolStudents)
    .innerJoin(schools, eq(schools.id, schoolStudents.schoolId))
    .where(and(eq(schoolStudents.profileId, profileId), isNull(schoolStudents.leftAt)));
  return rows.map((r) => ({ school: toSchool(r.schools), student: toStudent(r.school_students) }));
}

/**
 * Takes a student off every other school's list, whether they were there now or had left: they have joined `schoolId` with
 * the same account, and no earlier school may keep a hold on it. Says which classes they were in.
 */
export async function detachElsewhere(profileId: string, schoolId: string, now = new Date()): Promise<Array<{ schoolId: string; classId: string | null; name: string; wasThere: boolean }>> {
  const db = await getDb();
  const elsewhere = and(eq(schoolStudents.profileId, profileId), ne(schoolStudents.schoolId, schoolId));
  const rows = await db.select().from(schoolStudents).where(elsewhere).for("update");
  for (const r of rows) await db.update(schoolStudents).set({ profileId: null, madeBySchool: false, agreedAt: null, classId: null, leftAt: r.leftAt ?? now.toISOString() }).where(eq(schoolStudents.id, r.id));
  return rows.map((r) => ({ schoolId: r.schoolId, classId: r.classId, name: r.name, wasThere: r.leftAt === null }));
}

/** For the owner's page only (lib/server/adults/access.ts: ownerAccess). */
export async function schoolsByStatus(status?: SchoolStatus): Promise<School[]> {
  const rows = await (await getDb()).select().from(schools).where(status ? eq(schools.status, status) : undefined).orderBy(asc(schools.createdAt));
  return rows.map(toSchool);
}

/** For the owner only: the answer after the phone call. */
export async function decideSchool(id: string, status: Exclude<SchoolStatus, "waiting">, by: string, now = new Date()): Promise<boolean> {
  const done = await (await getDb()).update(schools).set({ status, decidedBy: by, decidedAt: now.toISOString() }).where(eq(schools.id, id)).returning({ id: schools.id });
  return done.length > 0;
}
