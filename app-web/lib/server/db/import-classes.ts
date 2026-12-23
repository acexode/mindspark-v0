import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { newClassCode } from "@/lib/domain/classes/code";
import type { ClassMember, ClassRoom, ClassTest, TestAttempt } from "@/lib/domain/classes/types";
import { readAllClasses } from "@/lib/server/classes/file-repo";
import type { Db } from "./client";
import { classAttempts, classes, classMembers, classTests, teachers } from "./schema";

/** Notes one row as found, and says whether to write it: false when it is already there, or on a dry run. */
export type Tally<K extends string> = (name: K, isNew: boolean) => boolean;
export type ClassCounts = "teachers" | "classes" | "classMembers" | "classTests" | "testAttempts";

interface WholeClass {
  room: ClassRoom;
  members: ClassMember[];
  tests: ClassTest[];
  attempts: TestAttempt[];
}

/**
 * Teachers, and their classes with everyone and everything in them, for `npm run db:import-dev`. Ids are kept, so a
 * teacher's account finds its classes and a student's profile its memberships and answers.
 *
 * A class comes across whole or not at all, and only when the database does not have it: a second run must never put
 * back a student who has left since, which would show the teacher results the student had taken away.
 *
 * The rows are written through `db` itself. The class store's own transactions open the process's shared database, which
 * on PGlite would be a second instance on the folder this script already has open.
 */
export async function importClasses(source: () => string, db: Db, tally: Tally<ClassCounts>): Promise<void> {
  const from = readAllClasses(source);

  for (const teacher of from.teachers) {
    const [there] = await db.select({ id: teachers.profileId }).from(teachers).where(eq(teachers.profileId, teacher.id));
    if (tally("teachers", !there)) await db.insert(teachers).values({ profileId: teacher.id, data: teacher, createdAt: teacher.createdAt });
  }

  for (const room of from.classes) {
    const tests = from.tests.filter((t) => t.classId === room.id);
    const whole: WholeClass = { room, members: from.members.filter((m) => m.classId === room.id), tests, attempts: tests.flatMap((t) => from.attemptsFor(t.id)) };
    const [there] = await db.select({ id: classes.id }).from(classes).where(eq(classes.id, room.id));
    const write = tally("classes", !there);
    for (let i = 0; i < whole.members.length; i++) tally("classMembers", !there);
    for (let i = 0; i < whole.tests.length; i++) tally("classTests", !there);
    for (let i = 0; i < whole.attempts.length; i++) tally("testAttempts", !there);
    if (write) await writeClass(db, whole);
  }
}

async function writeClass(db: Db, { room, members, tests, attempts }: WholeClass): Promise<void> {
  const code = await freeCode(db, room.code);
  await db.transaction(async (tx) => {
    await tx.insert(classes).values({ id: room.id, teacherId: room.teacherId, code, data: { ...room, code }, createdAt: room.createdAt });
    for (const m of members) await tx.insert(classMembers).values({ classId: m.classId, profileId: m.profileId, memberId: m.id, name: m.name, joinedAt: m.joinedAt });
    for (const t of tests) await tx.insert(classTests).values({ id: t.id, classId: t.classId, data: t, createdAt: t.createdAt });
    for (const a of attempts) await tx.insert(classAttempts).values({ testId: a.testId, profileId: a.profileId, data: a, startedAt: a.startedAt });
  });
}

/** The class's own code, or a new one when a different class in the database has it. Students already in need no code. */
async function freeCode(db: Db, wanted: string): Promise<string> {
  for (let code = wanted; ; code = newClassCode((n) => randomInt(n))) {
    const [taken] = await db.select({ id: classes.id }).from(classes).where(eq(classes.code, code));
    if (!taken) return code;
  }
}
