// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { adult, makeSchool, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`went ${to}`);
  },
}));
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const actions = await import("./list-actions");
const mine = await import("./student-actions");
const { readProfileById } = await import("@/lib/server/profile/store");
const { signIn, chooseOwnPassword } = await import("@/lib/server/auth");
const { clearTestCookies } = await import("@/tests/helpers/cookie-jar");
const { leaveClass } = await import("@/lib/server/classes/membership");
const { classRepo } = await import("@/lib/server/classes/store");
const { syncSchool } = await import("@/lib/server/schools/rooms");

/** What an action lets each person do, through the actions themselves: the browser can send any id to any of them. */
describe("the school list's actions", () => {
  useStoreMode("db");
  let head: Person, subject: Person, tutor: Person, stranger: Person, pupil: Person;
  let school: Awaited<ReturnType<typeof makeSchool>>, other: Awaited<ReturnType<typeof makeSchool>>;
  let S: string, elsewhere: string;
  const refused = expect.objectContaining({ ok: false });

  beforeAll(async () => {
    [head, subject, tutor, stranger] = [await adult("Mrs Adeyemi"), await adult("Mr Sani"), await adult("Miss Eze"), await adult("Mr Bello")];
    pupil = await student("Zainab Musa");
    school = await makeSchool("Unity College", head);
    other = await makeSchool("Crescent Academy", stranger);
    S = school.school.id;
    const teaches = await school.repo.addStaff({ profileId: subject.id, name: "Mr Sani", admin: false });
    await school.repo.setTeaching({ classId: school.klass.id, subjectKey: "maths", staffId: teaches.id });
    const leads = await school.repo.addStaff({ profileId: tutor.id, name: "Miss Eze", admin: false });
    await school.repo.changeClass(school.klass.id, { classTeacherId: leads.id });
    const second = await school.repo.addClass({ level: "SS1", arm: "" });
    if (second === "taken") throw new Error("taken");
    const [row] = (await school.repo.addStudents([{ classId: second.id, name: "Bala Umar", admissionNo: "" }])) as Array<{ id: string }>;
    elsewhere = row!.id;
    await syncSchool(school.repo);
  });

  /** Everything that can be asked about one student, with ids that are all real. */
  const all = (id: string) =>
    [
      () => actions.makeParentCode(S, id),
      () => actions.makeLinkCode(S, id),
      () => actions.giveNewPassword(S, id),
      ...changes(id),
    ] as Array<() => Promise<{ ok: boolean }>>;
  const changes = (id: string) => [
    () => actions.correctStudent(S, id, "Another Name", ""),
    () => actions.moveStudent(S, id, school.klass.id),
    () => actions.markLeft(S, id),
    () => actions.bringBack(S, id, school.klass.id),
    () => actions.takeOff(S, id),
  ];
  const wholeSchool = () => [
    () => actions.addToList(S, [{ name: "New Person", classId: school.klass.id, admissionNo: "" }]),
    () => actions.moveEveryoneUp(S, [{ from: school.klass.id, to: { kind: "leave" }, repeat: [], leave: [] }], "x"),
  ];

  it("refuses a subject teacher, another school's head, a student and nobody at all, for everything", async () => {
    const before = await school.repo.students({ left: true });
    for (const enter of [subject.enter, stranger.enter, pupil.enter, async () => clearTestCookies()]) {
      await enter();
      for (const ask of [...all(school.listed.id), ...wholeSchool(), () => actions.startSlips(S, 1, true), () => actions.makeSlips(S, [school.listed.id], false)]) expect(await ask()).toEqual(refused);
    }
    expect(await school.repo.students({ left: true })).toEqual(before);
  });

  it("a class teacher helps their own class with logging in, and changes nothing", async () => {
    await tutor.enter();
    for (const ask of [...changes(school.listed.id), ...wholeSchool()]) expect(await ask()).toMatchObject({ ok: false, message: "Only an administrator of the school can do that." });
    for (const ask of all(elsewhere)) expect(await ask()).toEqual(refused);
    expect(await actions.startSlips(S, 1, true)).toEqual({ ok: true });
    const made = await actions.makeSlips(S, [school.listed.id, elsewhere, other.listed.id], false);
    expect(made.ok && made.results.map((r) => r.ok)).toEqual([true, false, false]);
    expect((await school.repo.studentById(elsewhere))?.profileId).toBeNull();
    expect((await other.repo.studentById(other.listed.id))?.profileId).toBeNull();
    expect((await actions.makeParentCode(S, school.listed.id)).ok).toBe(true);
  });

  it("an administrator does it all for their own school, and nothing in another", async () => {
    await head.enter();
    expect(await actions.addToList(S, [{ name: "New Person", classId: school.klass.id, admissionNo: "7" }])).toMatchObject({ ok: true });
    expect(await actions.addToList(S, [{ name: "New Person", classId: other.klass.id, admissionNo: "" }])).toEqual(refused);
    expect(await actions.moveStudent(S, elsewhere, other.klass.id)).toEqual(refused);
    expect(await actions.correctStudent(S, other.listed.id, "Mine Now", "")).toEqual(refused);
    expect(await actions.correctStudent(other.school.id, other.listed.id, "Mine Now", "")).toEqual(refused);
    expect(await actions.correctStudent(S, elsewhere, "Bala Umaru", "")).toEqual({ ok: true });
    for (const junk of [null, "x", [{}], [{ name: 4, classId: school.klass.id, admissionNo: "" }], Array.from({ length: 1001 }, () => ({ name: "A B", classId: school.klass.id, admissionNo: "" }))]) expect(await actions.addToList(S, junk)).toEqual(refused);
    expect(await actions.makeSlips(S, Array.from({ length: 9 }, () => "x"), false)).toEqual(refused);
    expect(await actions.moveEveryoneUp(S, [{ from: "x", to: { kind: "nowhere" } }], "x")).toEqual(refused);
  });

  it("staff who leave can do nothing from that moment", async () => {
    const eze = (await school.repo.staff()).find((s) => s.profileId === tutor.id)!;
    await school.repo.changeStaff(eze.id, { leftAt: new Date().toISOString() });
    await tutor.enter();
    for (const ask of all(school.listed.id)) expect(await ask()).toEqual(refused);
    await school.repo.changeStaff(eze.id, { leftAt: null });
  });

  it("a student answers for themselves only, must say yes, and can't slip out of a school's class unseen", async () => {
    await head.enter();
    await actions.startSlips(S, 1, true);
    const made = await actions.makeSlips(S, [elsewhere], false);
    const [slip] = made.ok ? made.results.flatMap((r) => (r.ok ? [r.slip] : [])) : [];
    await school.repo.changeStudent(elsewhere, { classId: school.klass.id });
    clearTestCookies();
    expect((await signIn(slip!.username, slip!.password)).ok).toBe(true);
    await chooseOwnPassword("my very own words");
    const form = (fields: Record<string, string>) => Object.entries(fields).reduce((f, [k, v]) => (f.set(k, v), f), new FormData());
    expect((await mine.agreeToSchool({}, form({ school: S, name: "Bala" }))).error).toMatch(/tick/i);
    expect((await mine.agreeToSchool({}, form({ school: other.school.id, name: "Bala", agree: "on" }))).error).toBeTruthy();
    await expect(mine.agreeToSchool({}, form({ school: S, name: "Bala", agree: "on" }))).rejects.toThrow("went /home");
    const id = (await school.repo.studentById(elsewhere))!.profileId!;
    expect((await readProfileById(id))?.preferredName).toBe("Bala");
    const [membership] = await classRepo().membershipsOf(id);
    expect(await leaveClass(id, membership!.classId)).toEqual(refused);
    expect(await classRepo().membershipsOf(id)).not.toHaveLength(0);
    expect(await mine.takeBackAgreement(S)).toEqual({ ok: true });
    expect(await classRepo().membershipsOf(id)).toEqual([]);
  });
});
