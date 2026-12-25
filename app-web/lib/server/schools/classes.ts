import "server-only";
import { getCountry } from "@/lib/content/countries";
import { plural } from "@/lib/domain/classes/labels";
import { tidy } from "@/lib/domain/classes/words";
import { armProblem, MAX_ARMS, MAX_CLASSES, planClasses, readArms } from "@/lib/domain/schools/arms";
import { listWords } from "@/lib/domain/schools/staff-rules";
import { planSubjects, subjectsForNewClass, type SubjectLine } from "@/lib/domain/schools/subjects";
import type { School } from "@/lib/domain/schools/types";
import { countBeforeDeleting } from "@/lib/server/classes/settle";
import { classRepo } from "@/lib/server/classes/store";
import type { SchoolPass } from "./access";
import { addTeaching, dropTeaching, roomsOfClass, testsIn } from "./kept-rooms";
import { record } from "./log";
import { offeredSubjects } from "./offered";
import { allOrNothing, lockSchool, Refused, type Outcome } from "./outcome";
import { syncClass } from "./rooms";
import { classNameIn, namedClasses, subjectNamesOf } from "./view";

/** Changes to a school's classes and who teaches them. Each takes what `schoolAccess` gave, and is one transaction with its line in the record. */
export const actorOf = ({ adult, staff }: Pick<SchoolPass, "adult" | "staff">) => ({ id: adult.id, name: staff.name });
const GONE = "That class can't be found. Someone may have changed it. Reload the page.";

const say = (pass: SchoolPass, action: Parameters<typeof record>[0]["action"], said: string) => record({ action, said, actor: actorOf(pass), schoolId: pass.school.id });

async function fresh({ repo }: SchoolPass): Promise<School> {
  const school = await repo.school();
  if (!school) throw new Refused(GONE);
  return school;
}

export function addClasses(pass: SchoolPass, ticked: string[], rawArms: string): Promise<Outcome<{ added: number }>> {
  const { repo, school } = pass;
  return allOrNothing(async () => {
    const country = getCountry(school.country);
    const arms = readArms(rawArms);
    if (ticked.length === 0) throw new Refused("Tick at least one level.");
    if (arms.length > MAX_ARMS) throw new Refused(`That's more than ${MAX_ARMS} arms. Add them in two goes.`);
    const problem = arms.map(armProblem).find(Boolean);
    if (problem) throw new Refused(problem);
    await lockSchool(repo.schoolId);
    const [classes, teaching, { subjects }] = [await repo.classes(), await repo.teaching(), await fresh(pass)];
    const { add } = planClasses(ticked, arms, classes, country.classes.map((c) => c.id));
    if (add.length === 0) throw new Refused("The school already has all of those.");
    if (classes.length + add.length > MAX_CLASSES) throw new Refused(`A school can have ${MAX_CLASSES} classes at most.`);
    const offered = offeredSubjects(country);
    const rows: Array<{ classId: string; subjectKey: string }> = [];
    for (const input of add) {
      const made = await repo.addClass(input);
      if (made === "taken") throw new Refused("Someone else is adding classes too. Reload the page and try again.");
      rows.push(...subjectsForNewClass(input.level, { subjects, classes, teaching, offered }).map((subjectKey) => ({ classId: made.id, subjectKey })));
    }
    await addTeaching(repo, rows);
    const names = add.map((c) => classNameIn(school, c));
    await say(pass, "school-changed", `Added ${names.length > 6 ? `${names.length} classes, ${names[0]} to ${names.at(-1)}` : listWords(names)}`);
    return { added: add.length };
  });
}

export function renameClass(pass: SchoolPass, classId: string, raw: string): Promise<Outcome> {
  const { repo, school } = pass;
  const arm = tidy(raw);
  return allOrNothing(async () => {
    const problem = armProblem(arm);
    if (problem) throw new Refused(problem);
    await lockSchool(repo.schoolId);
    const [now, all] = [await repo.classById(classId), await repo.classes()];
    if (!now) throw new Refused(GONE);
    const next = { level: now.level, arm };
    if (all.some((c) => c.id !== classId && c.level === now.level && c.arm.toLowerCase() === arm.toLowerCase())) throw new Refused(`There is already a class called ${classNameIn(school, next)}.`);
    if ((await repo.changeClass(classId, { arm })) !== true) throw new Refused(GONE);
    await syncClass(repo, classId);
    await say(pass, "school-changed", `Renamed ${classNameIn(school, now)} to ${classNameIn(school, next)}`);
    return {};
  });
}

/** What deleting a class would take with it, for the question asked first. */
export async function testsOfClass({ repo }: SchoolPass, classId: string): Promise<number> {
  return (await classRepo().testsOf((await roomsOfClass(repo, classId)).map((r) => r.id))).length;
}

/** `testsSeen`: how many tests the person was told would go. Never more than that. */
export function removeClass(pass: SchoolPass, classId: string, testsSeen: number): Promise<Outcome> {
  const { repo, school } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const now = await repo.classById(classId);
    if (!now) throw new Refused(GONE);
    const name = classNameIn(school, now);
    const students = (await repo.students({ classId })).length;
    if (students > 0) throw new Refused(`${plural(students, "student")} ${students === 1 ? "is" : "are"} still in ${name}. Move them to another class first.`);
    if (await repo.hasRecords({ classId })) throw new Refused(`${name} has results or registers, so it can't be deleted. Rename it, or leave it empty.`);
    const rooms = await roomsOfClass(repo, classId);
    const tests = await classRepo().testsOf(rooms.map((r) => r.id));
    if (tests.length > testsSeen) throw new Refused(`${name} has ${plural(tests.length, "test")} now. Reload the page before you delete it.`);
    await countBeforeDeleting(tests);
    for (const room of rooms) await classRepo().removeClass(room.id);
    if (!(await repo.removeClass(classId))) throw new Refused(`Students are still in ${name}. Move them to another class first.`);
    await say(pass, "school-changed", `Deleted the class ${name}${tests.length > 0 ? ` with ${plural(tests.length, "test")}` : ""}`);
    return {};
  });
}

/** A member of staff here now, by id, or nobody when none is given. */
async function person({ repo }: SchoolPass, staffId: string | null) {
  if (!staffId) return null;
  const staff = await repo.staffById(staffId);
  if (!staff || staff.leftAt) throw new Refused("That person no longer works here. Reload the page.");
  return staff;
}

export function setClassTeacher(pass: SchoolPass, classId: string, staffId: string | null): Promise<Outcome> {
  const { repo, school } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const [now, next] = [await repo.classById(classId), await person(pass, staffId)];
    if (!now) throw new Refused(GONE);
    if (now.classTeacherId === (next?.id ?? null)) return {};
    const before = now.classTeacherId ? await repo.staffById(now.classTeacherId) : null;
    await repo.changeClass(classId, { classTeacherId: next?.id ?? null });
    const name = classNameIn(school, now);
    await say(pass, "class-handed-over", next ? `Made ${next.name} class teacher of ${name}${before ? ` in place of ${before.name}` : ""}` : `${before?.name ?? "Someone"} is no longer class teacher of ${name}`);
    return {};
  });
}

/** Who teaches one subject to one class. The one before loses it at once; the tests stay with the class. */
export function setTeacher(pass: SchoolPass, classId: string, subjectKey: string, staffId: string | null): Promise<Outcome> {
  const { repo, school } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const [klass, next, rows] = [await repo.classById(classId), await person(pass, staffId), await repo.teaching({ classId })];
    const row = rows.find((t) => t.subjectKey === subjectKey);
    if (!klass || !row) throw new Refused("That class no longer takes that subject. Reload the page.");
    if (row.staffId === (next?.id ?? null)) return {};
    const before = row.staffId ? await repo.staffById(row.staffId) : null;
    await repo.setTeaching({ classId, subjectKey, staffId: next?.id ?? null });
    await syncClass(repo, classId);
    const what = `${classNameIn(school, klass)} ${subjectNamesOf(school).get(subjectKey) ?? ""}`.trim();
    await say(pass, "class-handed-over", next ? `Gave ${what} to ${next.name}${before ? `, who takes over from ${before.name}` : ""}` : `${before?.name ?? "Someone"} no longer teaches ${what}`);
    return {};
  });
}

export function addClassSubjects(pass: SchoolPass, classId: string, keys: string[]): Promise<Outcome> {
  const { repo, school } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const [klass, { subjects }, rows] = [await repo.classById(classId), await fresh(pass), await repo.teaching({ classId })];
    if (!klass) throw new Refused(GONE);
    const add = subjects.filter((s) => keys.includes(s.key) && !rows.some((r) => r.subjectKey === s.key));
    if (add.length === 0) throw new Refused("Choose a subject to add.");
    if ((await addTeaching(repo, add.map((s) => ({ classId, subjectKey: s.key })))).length > 0) await syncClass(repo, classId);
    await say(pass, "school-changed", `${classNameIn(school, klass)} now takes ${listWords(add.map((s) => s.name))}`);
    return {};
  });
}

export function removeClassSubject(pass: SchoolPass, classId: string, subjectKey: string): Promise<Outcome> {
  const { repo, school } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const [klass, rows] = [await repo.classById(classId), await repo.teaching({ classId })];
    const row = rows.find((r) => r.subjectKey === subjectKey);
    if (!klass || !row) throw new Refused("That class no longer takes that subject. Reload the page.");
    await dropTeaching(repo, [row]);
    await say(pass, "school-changed", `${classNameIn(school, klass)} no longer takes ${subjectNamesOf(school).get(subjectKey) ?? subjectKey}`);
    return {};
  });
}

export type SaveSubjects = { ok: true } | { ok: false; message: string } | { ok: false; ask: string[] };

/** Saves the whole table of subjects. If a class would lose one that has a teacher or tests, asks first and says which. */
export async function saveSubjects(pass: SchoolPass, lines: SubjectLine[], sure: boolean): Promise<SaveSubjects> {
  const { repo } = pass;
  let ask: string[] = [];
  const saved = await allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const school = await fresh(pass);
    const [classes, teaching, staff] = [await namedClasses(school, repo), await repo.teaching(), await repo.staff()];
    const plan = planSubjects(lines, { subjects: school.subjects, classes, teaching, offered: offeredSubjects(getCountry(school.country)) });
    if (typeof plan === "string") throw new Refused(plan);
    const tests = await testsIn(plan.remove);
    const names = subjectNamesOf(school);
    ask = plan.remove.flatMap((row) => {
      const teacher = staff.find((s) => s.id === row.staffId)?.name;
      const n = tests.get(row.id) ?? 0;
      const facts = [teacher && `taught by ${teacher}`, n > 0 && `${plural(n, "test")}`].filter(Boolean).join(", ");
      return facts ? [`${classes.find((c) => c.id === row.classId)?.name} ${names.get(row.subjectKey)}: ${facts}`] : [];
    });
    if (ask.length > 0 && !sure) throw new Refused("");
    await dropTeaching(repo, plan.remove);
    await repo.changeSchool({ subjects: plan.subjects });
    for (const classId of await addTeaching(repo, plan.add)) await syncClass(repo, classId);
    if (plan.add.length + plan.remove.length > 0 || plan.subjects.length !== school.subjects.length) await say(pass, "school-changed", `Changed the school's subjects. It now teaches ${plural(plan.subjects.length, "subject")}`);
    return {};
  });
  if (!saved.ok && ask.length > 0 && !sure) return { ok: false, ask };
  return saved;
}
