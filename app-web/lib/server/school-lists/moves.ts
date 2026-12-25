import "server-only";
import { createHash } from "node:crypto";
import { getCountry } from "@/lib/content/countries";
import { nextLevel, stepsOf, type ClassMove } from "@/lib/domain/school-lists/move-up";
import { MAX_ADMISSION, nameProblem, tidyName } from "@/lib/domain/school-lists/names";
import { loginState } from "@/lib/domain/school-lists/status";
import type { SchoolStudent } from "@/lib/domain/schools/types";
import { inTransaction } from "@/lib/server/db/client";
import { deleteEverything } from "@/lib/server/erasure";
import { updateProfileById } from "@/lib/server/profile/store";
import { record } from "@/lib/server/schools/log";
import { syncClass } from "@/lib/server/schools/rooms";
import { actorOf, levelIds, nameOfClass, no, type ListPass, type Outcome } from "./access";
import { loginFacts } from "./facts";

/** Changes to a name on the list. Each one brings the test classes into step and is written down, in one transaction. */
const about = (pass: ListPass, student: Pick<SchoolStudent, "profileId">) => ({ actor: actorOf(pass), schoolId: pass.school.id, ...(student.profileId ? { aboutId: student.profileId } : {}) });
const className = (pass: ListPass, id: string | null) => {
  const c = pass.classes.find((k) => k.id === id);
  return c ? nameOfClass(getCountry(pass.school.country), c) : "no class";
};

/** Their lessons follow the class only when they were following it: a student who set another class themselves keeps it. */
async function followLevel(profileId: string | null, from: string | undefined, to: string): Promise<void> {
  if (profileId && from && from !== to) await updateProfileById(profileId, (p) => (p.educationLevel === "secondary" && p.classLevel === from ? { ...p, classLevel: to } : p));
}

export async function moveStudent(pass: ListPass, student: SchoolStudent, classId: string): Promise<Outcome> {
  const to = pass.classes.find((c) => c.id === classId);
  if (!to || student.leftAt) return no("That class is no longer there. Open this page again.");
  if (student.classId === classId) return { ok: true };
  await inTransaction(async () => {
    await pass.repo.changeStudent(student.id, { classId });
    await followLevel(student.profileId, pass.classes.find((c) => c.id === student.classId)?.level, to.level);
    if (student.classId) await syncClass(pass.repo, student.classId);
    await syncClass(pass.repo, classId);
    await record({ action: "student-moved", said: `Moved ${student.name} from ${className(pass, student.classId)} to ${className(pass, classId)}.`, ...about(pass, student) });
  });
  return { ok: true };
}

export async function correctStudent(pass: ListPass, student: SchoolStudent, rawName: string, admissionNo: string): Promise<Outcome> {
  const name = tidyName(rawName);
  const problem = nameProblem(name);
  if (problem) return no(problem);
  const number = admissionNo.trim().slice(0, MAX_ADMISSION) || null;
  if ((await pass.repo.changeStudent(student.id, { name, admissionNo: number })) === "taken") {
    const holder = (await pass.repo.students({ left: true })).find((s) => s.admissionNo?.toLowerCase() === number?.toLowerCase());
    return no(`${holder?.name ?? "Another student"}${holder?.leftAt ? ", who has left," : ""} already has that admission number.`);
  }
  if (student.classId) await syncClass(pass.repo, student.classId);
  return { ok: true };
}

/** Out of the school: staff see nothing more of theirs from this moment, and the account is only theirs. */
export async function markLeft(pass: ListPass, student: SchoolStudent): Promise<Outcome> {
  if (student.leftAt) return { ok: true };
  await inTransaction(async () => {
    await pass.repo.changeStudents([student.id], { classId: null, agreedAt: null, leftAt: new Date().toISOString() });
    await pass.repo.dropSlipCodes(student.id, student.profileId);
    if (student.classId) await syncClass(pass.repo, student.classId);
    await record({ action: "student-left", said: `Marked ${student.name} as having left ${pass.school.name}.`, ...about(pass, student) });
  });
  return { ok: true };
}

const A_MISTAKE = 30 * 24 * 60 * 60 * 1000;

/**
 * Back on the list, asked again to agree. Within a month it was probably a mistake and all is as before; after that the
 * account has been theirs alone for a while, so the school can no longer reset its password.
 */
export async function bringBack(pass: ListPass, student: SchoolStudent, classId: string): Promise<Outcome> {
  const klass = pass.classes.find((c) => c.id === classId);
  if (!klass) return no("Choose a class.");
  if (!student.leftAt) return { ok: true };
  const late = Date.now() - Date.parse(student.leftAt) > A_MISTAKE;
  await inTransaction(async () => {
    await pass.repo.changeStudent(student.id, { classId, leftAt: null, agreedAt: null, ...(late ? { madeBySchool: false } : {}) });
    await syncClass(pass.repo, classId);
    await record({ action: "student-moved", said: `Put ${student.name} back on the list, in ${className(pass, classId)}.`, ...about(pass, student) });
  });
  return { ok: true };
}

/** For a name added by mistake. Only while nobody has used the account: after that, "left" is the way, and the account is theirs. */
export async function takeOff(pass: ListPass, student: SchoolStudent): Promise<Outcome> {
  const state = loginState(student, student.profileId ? (await loginFacts([student.profileId])).get(student.profileId) : undefined);
  if (state !== "none" && state !== "waiting") return no(`${student.name} has used their account. Mark them as left instead.`);
  if (await pass.repo.hasRecords({ studentId: student.id })) return no(`${student.name} has results or attendance here. Mark them as left instead, and the school keeps its record.`);
  await inTransaction(async () => {
    await pass.repo.dropSlipCodes(student.id, student.profileId);
    await pass.repo.removeStudents([student.id]);
    await record({ action: "student-left", said: `Took ${student.name} off the list: added by mistake.`, actor: actorOf(pass), schoolId: pass.school.id });
  });
  if (student.profileId) await deleteEverything(student.profileId);
  return { ok: true };
}

/* ------------------------------------------------ the end of a year */

export interface MoveUpClass {
  id: string;
  name: string;
  level: string;
  arm: string;
  students: Array<{ id: string; name: string }>;
}
export interface MoveUpSheet {
  classes: MoveUpClass[];
  levels: Array<{ id: string; name: string }>;
  /** Stands for the lists as they were when the page was opened. */
  seen: string;
}

const stamp = (students: readonly SchoolStudent[]) =>
  createHash("sha256").update(students.map((s) => `${s.id}:${s.classId}`).sort().join("|")).digest("hex").slice(0, 24);

export async function moveUpSheet(pass: ListPass): Promise<MoveUpSheet> {
  const country = getCountry(pass.school.country);
  const students = await pass.repo.students();
  return {
    classes: pass.classes.map((c) => ({ id: c.id, name: nameOfClass(country, c), level: c.level, arm: c.arm, students: students.filter((s) => s.classId === c.id).map((s) => ({ id: s.id, name: s.name })) })),
    levels: country.classes.map((c) => ({ id: c.id, name: c.name })),
    seen: stamp(students),
  };
}

/** All of it or none of it. Refused when anybody changed a list since the page was opened. */
export async function moveEveryoneUp(pass: ListPass, moves: readonly ClassMove[], seen: string): Promise<Outcome<{ moved: number; left: number }>> {
  const country = getCountry(pass.school.country);
  const levels = levelIds(country);
  return inTransaction(async () => {
    const [students, classes] = await Promise.all([pass.repo.students(), pass.repo.classes()]);
    if (stamp(students) !== seen) return no("A class list has changed since you opened this page, so nothing was moved. Open it again to see the lists as they are now.");
    const byId = new Map(students.map((s) => [s.id, s]));
    const lists = new Map(classes.map((c) => [c.id, students.filter((s) => s.classId === c.id).map((s) => s.id)]));
    const plan = stepsOf(moves, classes, levels, lists);
    if (!plan.ok) return plan;

    const now = new Date().toISOString();
    const touched = new Set<string>();
    let moved = 0;
    let left = 0;
    for (const step of plan.steps) {
      const from = classes.find((c) => c.id === step.from)!;
      const people = step.ids.map((id) => byId.get(id)!);
      touched.add(from.id);
      if (step.to === null) {
        left += await pass.repo.changeStudents(step.ids, { classId: null, agreedAt: null, leftAt: now });
        for (const s of people) {
          await pass.repo.dropSlipCodes(s.id, s.profileId);
          await record({ action: "student-left", said: `Marked ${s.name} as having left ${pass.school.name}.`, ...about(pass, s) });
        }
        continue;
      }
      let to = classes.find((c) => c.id === step.to);
      if (step.to === "make") {
        const level = nextLevel(from.level, levels)!;
        to = classes.find((c) => c.level === level && c.arm.toLowerCase() === from.arm.toLowerCase());
        if (!to) {
          const made = await pass.repo.addClass({ level, arm: from.arm });
          if (made === "taken") throw new Error("a class was made twice");
          classes.push(made);
          to = made;
        }
      }
      moved += await pass.repo.changeStudents(step.ids, { classId: to!.id });
      touched.add(to!.id);
      const said = `from ${nameOfClass(country, from)} to ${nameOfClass(country, to!)}`;
      await record({ action: "student-moved", said: `Moved ${people.length === 1 ? "1 student" : `${people.length} students`} up ${said}.`, actor: actorOf(pass), schoolId: pass.school.id });
      for (const s of people.filter((p) => p.profileId)) {
        await followLevel(s.profileId, from.level, to!.level);
        await record({ action: "student-moved", said: `Moved ${s.name} up ${said}.`, ...about(pass, s) });
      }
    }
    for (const id of touched) await syncClass(pass.repo, id);
    return { ok: true, moved, left };
  });
}
