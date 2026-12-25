// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { todayIn } from "@/lib/domain/schools/calendar";
import type { DayMark } from "@/lib/domain/school-days/types";
import { adult, makeSchool, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const { takeRegister } = await import("@/features/school-days/server/register-actions");
const { registerDay, registerTerm } = await import("./register");
const { schoolRegisters } = await import("./all-classes");
const { attendanceOf, registersDue } = await import("./mine");
const { attendanceFor } = await import("./totals");
const { headToday } = await import("./head");
const { updateProfileById } = await import("@/lib/server/profile/store");

const today = todayIn("Africa/Lagos");
const shift = (by: number) => new Date(Date.parse(`${today}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
const calendar = { year: "2026/2027", term: 0, startsOn: shift(-30), endsOn: shift(30) };

describe("the register", () => {
  useStoreMode("db");
  type Made = Awaited<ReturnType<typeof makeSchool>>;
  let unity: Made, crescent: Made, head: Person, ruth: Person, samuel: Person, other: Person, ada: Person;
  let obi = "";

  beforeAll(async () => {
    [head, other, ruth, samuel, ada] = [await adult("Mrs Adeyemi"), await adult("Mr Bello"), await adult("Ruth Eze"), await adult("Samuel Sani"), await student("Ada")];
    [unity, crescent] = [await makeSchool("Unity College", head), await makeSchool("Crescent Academy", other)];
    for (const made of [unity, crescent]) {
      await made.repo.changeSchool({ calendar });
      Object.assign(made.school, { calendar, status: "approved" }); // as a page would read it now
    }
    const classTeacher = await unity.repo.addStaff({ profileId: ruth.id, name: "Ruth Eze", admin: false });
    await unity.repo.changeClass(unity.klass.id, { classTeacherId: classTeacher.id });
    const maths = await unity.repo.addStaff({ profileId: samuel.id, name: "Samuel Sani", admin: false });
    await unity.repo.setTeaching({ classId: unity.klass.id, subjectKey: "maths", staffId: maths.id });
    await unity.repo.changeStudent(unity.listed.id, { profileId: ada.id }); // linked, and hasn't agreed to share
    const made = await unity.repo.addStudents([{ classId: unity.klass.id, name: "Obi Chidi", admissionNo: null }]);
    if (made === "taken") throw new Error("taken");
    obi = made[0]!.id;
  });

  const seen = async (day = today) => (await unity.repo.registers({ classId: unity.klass.id, from: day, to: day }))[0]?.takenAt ?? null;
  const save = async (marks: Record<string, DayMark>, extra: object = {}) => takeRegister(unity.school.id, unity.klass.id, { day: today, marks, seen: await seen(), weekend: true, ...extra });
  const changes = async () => (await unity.repo.log()).filter((e) => e.action === "register-changed").map((e) => e.said);

  it("only the class teacher and administrators can take it", async () => {
    const marks = { [unity.listed.id]: "here", [obi]: "here" } as const;
    for (const who of [samuel, other, ada]) {
      await who.enter();
      expect(await save(marks), who.name).toMatchObject({ ok: false });
    }
    await head.enter();
    expect(await takeRegister(unity.school.id, crescent.klass.id, { day: today, marks: {}, seen: null, weekend: true })).toMatchObject({ ok: false, reason: "not-found" });
    expect(await takeRegister(crescent.school.id, crescent.klass.id, { day: today, marks: {}, seen: null, weekend: true })).toMatchObject({ ok: false, reason: "not-found" });
    expect(await seen()).toBeNull();
  });

  it("is saved whole, says who took it, and today's can be put right without a line in the record", async () => {
    await ruth.enter();
    const due = async () => (await registersDue(ruth.id)).map((r) => r.taken);
    if (new Date(`${today}T00:00:00Z`).getUTCDay() % 6 !== 0) expect(await due()).toEqual([false]);
    expect(await save({ [unity.listed.id]: "absent" })).toMatchObject({ ok: false, message: expect.stringContaining("Obi Chidi has joined") });
    expect(await save({ [unity.listed.id]: "absent", [obi]: "late", intruder: "here" })).toEqual({ ok: true });
    expect(await due()).toEqual([true]);
    const view = await registerDay(unity);
    expect(view).toMatchObject({ isToday: true, problem: null, taken: { by: "Ruth Eze" } });
    expect(view.rows.map((r) => [r.name, r.mark])).toEqual([["Ada Obi", "absent"], ["Obi Chidi", "late"]]);
    expect(await save({ [unity.listed.id]: "late", [obi]: "late" })).toEqual({ ok: true });
    expect(await changes()).toEqual([]);
  });

  it("won't let one person write over another's without seeing it", async () => {
    await head.enter();
    expect(await save({ [unity.listed.id]: "here", [obi]: "here" }, { seen: null })).toMatchObject({ ok: false, message: expect.stringContaining("Ruth Eze saved this register") });
  });

  it("refuses the future, days outside the term, made-up days, and a weekend nobody meant", async () => {
    await ruth.enter();
    const marks = { [unity.listed.id]: "here", [obi]: "here" } as const;
    for (const day of [shift(1), shift(-31), "2026-02-31", "yesterday"]) expect(await save(marks, { day, seen: null }), day).toMatchObject({ ok: false });
    const saturday = [1, 2, 3, 4, 5, 6, 7].map((n) => shift(-n)).find((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 6)!;
    expect(await save(marks, { day: saturday, seen: null, weekend: false })).toMatchObject({ ok: false, message: expect.stringContaining("is a weekend") });
    expect(await save({ ...marks, [obi]: "asleep" } as never)).toMatchObject({ ok: false });
  });

  it("an earlier day is written in the school's record, with who and what", async () => {
    const day = shift(-3);
    await ruth.enter();
    expect(await save({ [unity.listed.id]: "here", [obi]: "absent" }, { day, seen: null })).toEqual({ ok: true });
    await head.enter();
    expect(await save({ [unity.listed.id]: "here", [obi]: "absent" }, { day, seen: await seen(day) })).toEqual({ ok: true }); // nothing changed
    expect(await save({ [unity.listed.id]: "here", [obi]: "here" }, { day, seen: await seen(day) })).toEqual({ ok: true });
    const said = await changes();
    expect(said).toHaveLength(2);
    expect(said[0]).toContain("Obi Chidi: absent to here");
    expect(said[1]).toMatch(/Filled in SS2 Gold's register .* 1 absent, 0 late, 1 here/);
    expect((await unity.repo.log())[0]!.aboutId).toBeNull(); // the school's own business, not news on a student's home page
  });

  it("adds up for the class, the student and the school", async () => {
    const term = (await registerTerm(unity))!;
    expect(term.students.find((s) => s.id === unity.listed.id)).toMatchObject({ opened: 2, present: 2, late: 1, absent: 0 });
    expect((await attendanceFor(unity.repo, { studentIds: [obi], from: calendar.startsOn, to: calendar.endsOn })).get(obi)).toEqual({ opened: 2, present: 2, late: 1, absent: 0 });
    const [own] = await attendanceOf(ada.id, "Ada");
    expect(own).toMatchObject({ school: "Unity College", line: "Ada was in school on all 2 days the register was taken this term. Late once.", days: [{ day: today, mark: "late" }] });
    expect(await attendanceOf(samuel.id)).toEqual([]);
    expect((await schoolRegisters(unity)).classes).toMatchObject([{ name: "SS2 Gold", taken: { late: 2, here: 0 } }]);
    expect((await schoolRegisters(crescent)).classes).toMatchObject([{ taken: null }]);
  });

  it("the head's table counts only students who agreed, from three of them up", async () => {
    const usage = async () => (await headToday({ ...unity, staff: unity.staff })).classes[0]!.usage;
    expect(await usage()).toBeNull();
    const more = await unity.repo.addStudents(["One", "Two", "Three"].map((name) => ({ classId: unity.klass.id, name, admissionNo: null })));
    if (more === "taken") throw new Error("taken");
    for (const [i, row] of more.entries()) {
      const person = await student(row.name);
      await updateProfileById(person.id, (p) => ({ ...p, activity: i === 0 ? {} : { [todayIn("Africa/Lagos")]: { answered: 6, correct: 3, lessons: 0 } } }));
      await unity.repo.changeStudent(row.id, { profileId: person.id, agreedAt: i === 2 ? null : new Date().toISOString() });
    }
    expect(await usage()).toBeNull(); // two agreed
    await unity.repo.changeStudent(more[2]!.id, { agreedAt: new Date().toISOString() });
    expect(await usage()).toEqual({ studied: 2, of: 3, answers: 4 });
    const seenByOthers = await headToday({ ...unity, staff: { ...unity.staff, admin: false } });
    expect(seenByOthers).toEqual({ classes: [], needs: [] });
  });
});
