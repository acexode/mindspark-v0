import { randomInt } from "node:crypto";
import { getCountry } from "@/lib/content/countries";
import { newClassCode } from "@/lib/domain/classes/code";
import { NO_TEACHER, type ClassRoom } from "@/lib/domain/classes/types";
import { schoolClassName } from "@/lib/domain/schools/names";
import type { SchoolClass, Teaching } from "@/lib/domain/schools/types";
import { testSubject } from "@/lib/server/classes/bank";
import { classRepo } from "@/lib/server/classes/store";
import { inTransaction } from "@/lib/server/db/client";
import type { SchoolRepo } from "./repo";

/**
 * Keeps the classes that sit tests (lib/domain/classes) in step with a school's own lists. A school says "Mrs Obi teaches
 * SS2 Gold Mathematics"; that becomes a class of hers, holding the SS2 Gold students who have an account and have agreed to
 * what staff see. Everything already built for teachers then works unchanged.
 *
 * Call `syncClass` after anything that changes who teaches a class, who is in it, or what it is called, in the same
 * transaction. It can be run any number of times. It never deletes a class that has tests: with nobody teaching it, it waits.
 */
const MAX_IN_CLASS = 500;

export function syncClass(repo: SchoolRepo, classId: string): Promise<void> {
  return inTransaction(async () => {
    const [school, schoolClass, teaching, staff, students] = await Promise.all([repo.school(), repo.classById(classId), repo.teaching({ classId }), repo.staff(), repo.students({ classId })]);
    if (!school || !schoolClass) return;
    const country = getCountry(school.country);
    const level = country.classes.find((c) => c.id === schoolClass.level);
    if (!level) return;

    for (const row of teaching) {
      const subject = school.subjects.find((s) => s.key === row.subjectKey);
      const room = await roomFor(repo, row, schoolClass, {
        name: `${schoolClassName(level.name, schoolClass.arm)} ${subject?.name ?? ""}`.trim(),
        level: level.level,
        subjectId: subject?.subjectId,
        teacherId: staff.find((s) => s.id === row.staffId)?.profileId ?? NO_TEACHER,
      });
      if (!room) continue;
      const wanted = new Map(students.flatMap((s) => (s.profileId && s.agreedAt ? [[s.profileId, s.name] as const] : [])));
      const there = await classRepo().membersOf([room.id]);
      for (const member of there) {
        const name = wanted.get(member.profileId);
        // A name corrected on the list is corrected here: out and in again, under the same id the teacher's screen knows.
        if (name === member.name) wanted.delete(member.profileId);
        else await classRepo().removeMember(room.id, { memberId: member.id });
      }
      for (const [profileId, name] of wanted) {
        const before = there.find((m) => m.profileId === profileId);
        // In this class from today, whenever they agreed: someone who moves up was not absent from last year's tests.
        await classRepo().addMember({ id: before?.id ?? crypto.randomUUID(), classId: room.id, profileId, name, joinedAt: before?.joinedAt ?? new Date().toISOString() }, MAX_IN_CLASS);
      }
    }
  });
}

interface RoomFacts {
  name: string;
  level: ClassRoom["level"];
  subjectId: string | undefined;
  teacherId: string;
}

/** The class behind one row of the timetable, brought up to date or made. Null when there is nothing to test the subject with. */
async function roomFor(repo: SchoolRepo, row: Teaching, schoolClass: SchoolClass, { name, level, subjectId, teacherId }: RoomFacts): Promise<ClassRoom | null> {
  const existing = row.roomId ? await classRepo().getClass(row.roomId) : null;
  if (existing) {
    const next: ClassRoom = { ...existing, name, teacherId, classLevel: schoolClass.level };
    if (next.name !== existing.name || next.teacherId !== existing.teacherId || next.classLevel !== existing.classLevel) await classRepo().updateClass(existing.id, () => next);
    return next;
  }
  // Made when somebody first teaches it: until then there is no one to set a test.
  if (teacherId === NO_TEACHER || !subjectId || !testSubject(subjectId, schoolClass.level)) return null;
  const base = { id: crypto.randomUUID(), teacherId, schoolId: repo.schoolId, schoolClassId: schoolClass.id, joining: false, name, level, classLevel: schoolClass.level, subjectIds: [subjectId], createdAt: new Date().toISOString() };
  for (let tries = 0; tries < 8; tries += 1) {
    const room: ClassRoom = { ...base, code: newClassCode((n) => randomInt(n)) };
    if (!(await classRepo().insertClass(room))) continue;
    await repo.changeTeaching(row.id, { roomId: room.id });
    return room;
  }
  throw new Error("No free class code was found.");
}

/** Every class of a school: after someone leaves, or a subject is renamed. */
export async function syncSchool(repo: SchoolRepo): Promise<void> {
  for (const c of await repo.classes()) await syncClass(repo, c.id);
}
