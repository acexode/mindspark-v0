import { and, eq, sql } from "drizzle-orm";
import { NO_TEACHER, type ClassRoom } from "@/lib/domain/classes/types";
import type { Teaching } from "@/lib/domain/schools/types";
import { classRepo } from "@/lib/server/classes/store";
import { getDb } from "@/lib/server/db/client";
import { classes } from "@/lib/server/db/schema";
import type { SchoolRepo } from "./repo";

/**
 * When a class stops taking a subject, its tests must not vanish. The class that holds them (rooms.ts) is set aside with
 * nobody teaching it, and is taken up again, tests and all, if the subject comes back. One with no tests is just removed.
 */
const inSchool = (schoolId: string) => sql`${classes.data}->>'schoolId' = ${schoolId}`;

/** Everything one of the school's classes has ever sat tests in, set aside or not. */
export async function roomsOfClass(repo: SchoolRepo, classId: string): Promise<ClassRoom[]> {
  const rows = await (await getDb()).select({ data: classes.data }).from(classes).where(and(inSchool(repo.schoolId), sql`${classes.data}->>'schoolClassId' = ${classId}`));
  return rows.map((r) => r.data as ClassRoom);
}

/** How many tests each of these lines of the timetable has. */
export async function testsIn(rows: readonly Teaching[]): Promise<Map<string, number>> {
  const byRoom = new Map<string, number>();
  for (const test of await classRepo().testsOf(rows.flatMap((r) => r.roomId ?? []))) byRoom.set(test.classId, (byRoom.get(test.classId) ?? 0) + 1);
  return new Map(rows.map((r) => [r.id, r.roomId ? (byRoom.get(r.roomId) ?? 0) : 0]));
}

/** Takes subjects away from classes. In the caller's transaction. */
export async function dropTeaching(repo: SchoolRepo, rows: readonly Teaching[]): Promise<void> {
  const tests = await testsIn(rows);
  for (const row of rows) {
    if (row.roomId && tests.get(row.id)) await classRepo().updateClass(row.roomId, (room) => ({ ...room, teacherId: NO_TEACHER }));
    else if (row.roomId) await classRepo().removeClass(row.roomId);
    await repo.removeTeaching(row.id);
  }
}

/** Gives classes new subjects, with nobody teaching them yet, and any tests set aside from before. Returns the classes that got some back. */
export async function addTeaching(repo: SchoolRepo, rows: ReadonlyArray<{ classId: string; subjectKey: string }>): Promise<string[]> {
  if (rows.length === 0) return [];
  await repo.addTeaching(rows);
  const subjects = (await repo.school())?.subjects ?? [];
  const aside = (await (await getDb()).select({ data: classes.data }).from(classes).where(and(eq(classes.teacherId, NO_TEACHER), inSchool(repo.schoolId)))).map((r) => r.data as ClassRoom);
  if (aside.length === 0) return [];
  const teaching = await repo.teaching();
  const used = new Set(teaching.map((t) => t.roomId));
  const back: string[] = [];
  for (const { classId, subjectKey } of rows) {
    const subjectId = subjects.find((s) => s.key === subjectKey)?.subjectId;
    const room = subjectId ? aside.find((r) => r.schoolClassId === classId && r.subjectIds.includes(subjectId) && !used.has(r.id)) : undefined;
    const row = teaching.find((t) => t.classId === classId && t.subjectKey === subjectKey);
    if (!room || !row || row.roomId) continue;
    await repo.changeTeaching(row.id, { roomId: room.id });
    used.add(room.id);
    back.push(classId);
  }
  return [...new Set(back)];
}
