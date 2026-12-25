import { and, count, eq, inArray, sql } from "drizzle-orm";
import { NO_TEACHER, type ClassMember, type ClassRoom, type ClassTest, type Teacher, type TestAttempt } from "@/lib/domain/classes/types";
import { inTransaction, type Db } from "@/lib/server/db/client";
import { isUniqueViolation } from "@/lib/server/db/errors";
import { classAttempts, classes, classMembers, classTests, teachers } from "@/lib/server/db/schema";
import type { ClassRepo } from "./class-repo";

const toMember = (row: typeof classMembers.$inferSelect): ClassMember => ({
  id: row.memberId,
  classId: row.classId,
  profileId: row.profileId,
  name: row.name,
  joinedAt: new Date(row.joinedAt).toISOString(),
});

/** Database mode. Members, tests and attempts go with their class (ON DELETE CASCADE). */
export function createDbClassRepo(getDb: () => Promise<Db>): ClassRepo {
  const room = (row: { data: unknown } | undefined) => (row ? (row.data as ClassRoom) : null);
  const oneAttempt = (testId: string, profileId: string) => and(eq(classAttempts.testId, testId), eq(classAttempts.profileId, profileId));
  /** The test, held still against a change of times but not against other students: they share this lock. */
  const heldTest = async (db: Db, testId: string) => {
    const [row] = await db.select({ data: classTests.data }).from(classTests).where(eq(classTests.id, testId)).for("share");
    return row ? (row.data as ClassTest) : null;
  };

  return {
    getTeacher: async (id) => {
      const [row] = await (await getDb()).select().from(teachers).where(eq(teachers.profileId, id));
      return row ? (row.data as Teacher) : null;
    },
    putTeacher: async (teacher) => {
      await (await getDb())
        .insert(teachers)
        .values({ profileId: teacher.id, data: teacher })
        .onConflictDoUpdate({ target: teachers.profileId, set: { data: teacher, updatedAt: sql`now()` } });
    },
    removeTeacher: (id) =>
      inTransaction(async () => {
        const db = await getDb();
        // A school's class stays with the school, waiting for its next teacher; the teacher's own go with them.
        const theirs = await db.select({ data: classes.data }).from(classes).where(eq(classes.teacherId, id)).for("update");
        for (const room of theirs.map((r) => r.data as ClassRoom).filter((r) => r.schoolId)) {
          await db.update(classes).set({ teacherId: NO_TEACHER, data: { ...room, teacherId: NO_TEACHER } }).where(eq(classes.id, room.id));
        }
        await db.delete(classes).where(eq(classes.teacherId, id));
        await db.delete(teachers).where(eq(teachers.profileId, id));
      }),

    insertClass: async (value) => {
      const made = await (await getDb())
        .insert(classes)
        .values({ id: value.id, teacherId: value.teacherId, code: value.code, data: value, createdAt: value.createdAt })
        .onConflictDoNothing()
        .returning({ id: classes.id });
      return made.length > 0;
    },
    getClass: async (id) => room((await (await getDb()).select({ data: classes.data }).from(classes).where(eq(classes.id, id)))[0]),
    getClasses: async (ids) => {
      if (ids.length === 0) return [];
      const rows = await (await getDb()).select({ data: classes.data }).from(classes).where(inArray(classes.id, ids)).orderBy(classes.createdAt);
      return rows.map((r) => r.data as ClassRoom);
    },
    classByCode: async (code) => room((await (await getDb()).select({ data: classes.data }).from(classes).where(eq(classes.code, code)))[0]),
    classesOf: async (teacherId) => {
      const rows = await (await getDb()).select({ data: classes.data }).from(classes).where(eq(classes.teacherId, teacherId)).orderBy(classes.createdAt);
      return rows.map((r) => r.data as ClassRoom);
    },
    updateClass: async (id, change) => {
      try {
        return await inTransaction(async () => {
          const db = await getDb();
          const [row] = await db.select({ data: classes.data }).from(classes).where(eq(classes.id, id)).for("update");
          if (!row) return false;
          const next = change(row.data as ClassRoom);
          await db.update(classes).set({ data: next, code: next.code, teacherId: next.teacherId }).where(eq(classes.id, id));
          return true;
        });
      } catch (error) {
        if (isUniqueViolation(error)) return false;
        throw error;
      }
    },
    removeClass: async (id) => {
      await (await getDb()).delete(classes).where(eq(classes.id, id));
    },

    addMember: (member, max) =>
      inTransaction(async () => {
        const db = await getDb();
        // The class row's lock: two students taking the last place at once are counted one after the other.
        const [held] = await db.select({ id: classes.id }).from(classes).where(eq(classes.id, member.classId)).for("update");
        if (!held) return false;
        const [row] = await db.select({ n: count() }).from(classMembers).where(eq(classMembers.classId, member.classId));
        if ((row?.n ?? 0) >= max) return false;
        const added = await db
          .insert(classMembers)
          .values({ classId: member.classId, profileId: member.profileId, memberId: member.id, name: member.name, joinedAt: member.joinedAt })
          .onConflictDoNothing()
          .returning({ id: classMembers.memberId });
        return added.length > 0;
      }),
    membersOf: async (classIds) => {
      if (classIds.length === 0) return [];
      return (await (await getDb()).select().from(classMembers).where(inArray(classMembers.classId, classIds)).orderBy(classMembers.joinedAt)).map(toMember);
    },
    membershipsOf: async (profileId) =>
      (await (await getDb()).select().from(classMembers).where(eq(classMembers.profileId, profileId)).orderBy(classMembers.joinedAt)).map(toMember),
    removeMember: async (classId, by) => {
      const who = "profileId" in by ? eq(classMembers.profileId, by.profileId) : eq(classMembers.memberId, by.memberId);
      const gone = await (await getDb()).delete(classMembers).where(and(eq(classMembers.classId, classId), who)).returning({ id: classMembers.memberId });
      return gone.length > 0;
    },

    insertTest: async (test) => {
      await (await getDb()).insert(classTests).values({ id: test.id, classId: test.classId, data: test, createdAt: test.createdAt });
    },
    getTest: async (id) => {
      const [row] = await (await getDb()).select({ data: classTests.data }).from(classTests).where(eq(classTests.id, id));
      return row ? (row.data as ClassTest) : null;
    },
    testsOf: async (classIds) => {
      if (classIds.length === 0) return [];
      const rows = await (await getDb()).select({ data: classTests.data }).from(classTests).where(inArray(classTests.classId, classIds)).orderBy(classTests.createdAt);
      return rows.map((r) => r.data as ClassTest);
    },
    changeTest: (id, fn) =>
      inTransaction(async () => {
        const db = await getDb();
        const [row] = await db.select({ data: classTests.data }).from(classTests).where(eq(classTests.id, id)).for("update");
        const out = fn(row ? (row.data as ClassTest) : null);
        if (out.write && row) await db.update(classTests).set({ data: out.write }).where(eq(classTests.id, id));
        return out.result;
      }),
    removeTest: async (id) => {
      await (await getDb()).delete(classTests).where(eq(classTests.id, id));
    },

    startAttempt: (testId, fn) =>
      inTransaction(async () => {
        const db = await getDb();
        const { result, write: attempt } = fn(await heldTest(db, testId));
        if (attempt) await db.insert(classAttempts).values({ testId, profileId: attempt.profileId, data: attempt, startedAt: attempt.startedAt }).onConflictDoNothing();
        return result;
      }),
    getAttempt: async (testId, profileId) => {
      const [row] = await (await getDb()).select({ data: classAttempts.data }).from(classAttempts).where(oneAttempt(testId, profileId));
      return row ? (row.data as TestAttempt) : null;
    },
    attemptsFor: async (testIds) => {
      if (testIds.length === 0) return [];
      const rows = await (await getDb()).select({ data: classAttempts.data }).from(classAttempts).where(inArray(classAttempts.testId, testIds));
      return rows.map((r) => r.data as TestAttempt);
    },
    attemptsBy: async (profileId) => {
      const rows = await (await getDb()).select({ data: classAttempts.data }).from(classAttempts).where(eq(classAttempts.profileId, profileId));
      return rows.map((r) => r.data as TestAttempt);
    },
    changeAttempt: (testId, profileId, fn) =>
      inTransaction(async () => {
        const db = await getDb();
        const test = await heldTest(db, testId);
        const [row] = await db.select({ data: classAttempts.data }).from(classAttempts).where(oneAttempt(testId, profileId)).for("update");
        const out = fn(row ? (row.data as TestAttempt) : null, test);
        if (out.write && row) await db.update(classAttempts).set({ data: out.write }).where(oneAttempt(testId, profileId));
        return out.result;
      }),
    changeSittings: (testId, fn) =>
      inTransaction(async () => {
        const db = await getDb();
        const [row] = await db.select({ data: classTests.data }).from(classTests).where(eq(classTests.id, testId)).for("update");
        const attempts = await db.select({ data: classAttempts.data }).from(classAttempts).where(eq(classAttempts.testId, testId)).for("update");
        const out = fn(row ? (row.data as ClassTest) : null, attempts.map((a) => a.data as TestAttempt));
        for (const attempt of out.attempts ?? []) await db.update(classAttempts).set({ data: attempt }).where(oneAttempt(testId, attempt.profileId));
        if (out.test && row) await db.update(classTests).set({ data: out.test }).where(eq(classTests.id, testId));
        return out.result;
      }),

    removeStudent: (profileId) =>
      inTransaction(async () => {
        const db = await getDb();
        await db.delete(classMembers).where(eq(classMembers.profileId, profileId));
        await db.delete(classAttempts).where(eq(classAttempts.profileId, profileId));
        await db
          .update(classTests)
          .set({ data: sql`${classTests.data} #- array['extra', 'people', ${profileId}]::text[]` })
          .where(sql`${classTests.data} #> array['extra', 'people', ${profileId}]::text[] is not null`);
      }),
  };
}
