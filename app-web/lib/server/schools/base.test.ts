// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { adult, makeSchool, oldTeacher, PASSWORD, student } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const auth = await import("@/lib/server/auth");
const { adultAccess } = await import("@/lib/server/adults/access");
const { areasOf, landingFor } = await import("@/lib/server/adults/landing");
const { childrenOf, guardiansOf, linkGuardian } = await import("@/lib/server/adults/guardians");
const { teacherAccess } = await import("@/lib/server/classes/access");
const { createClass } = await import("@/lib/server/classes/teacher");
const { classRepo } = await import("@/lib/server/classes/store");
const { deleteEverything, storesHolding } = await import("@/lib/server/erasure");
const { createInvite, lookAtInvite, spendInvite } = await import("./invites");
const { syncClass } = await import("./rooms");
const { record } = await import("./log");

const now = () => new Date().toISOString();

describe("what schools and parents are built on", () => {
  useStoreMode("db");

  it("an adult is no student, and goes where they belong: school, classes, children", async () => {
    const head = await adult("Mrs Adeyemi");
    expect(await auth.currentProfileId()).toBeNull();
    const account = (await auth.currentAccount())!;
    expect(await landingFor(account)).toBe("/start");
    expect(await teacherAccess()).toMatchObject({ ok: false, reason: "not-teaching" });

    const { school, repo, klass } = await makeSchool("Unity College", head);
    await syncClass(repo, klass.id);
    const child = await student("Ada");
    await linkGuardian({ adultId: head.id, childId: child.id, via: "child", shares: null, consent: null });
    expect((await areasOf(account)).map((a) => a.kind)).toEqual(["school", "teaching", "family"]);
    expect(await landingFor(account)).toBe(`/school/${school.id}`);
    await head.enter();
    expect(await teacherAccess()).toMatchObject({ ok: true, teacher: { name: "Mrs Adeyemi", school: "Unity College" } });
  });

  it("a password somebody else chose opens nothing but the page to change it", async () => {
    const ada = await student("Ada"); // signed in here, now
    expect(await auth.resetPassword(ada.id, "slip password 42")).toBe(true);
    expect(await auth.currentAccount()).toBeNull(); // signed out everywhere
    expect(await auth.signIn(ada.email, PASSWORD)).toMatchObject({ ok: false });
    expect(await auth.signIn(ada.email, "slip password 42")).toMatchObject({ ok: true });
    expect((await auth.currentAccount())?.temporaryPassword).toBe(true);
    expect(await auth.chooseOwnPassword("only ada knows this")).toBe(true);
    expect(await auth.currentAccount()).toMatchObject({ profileId: ada.id, temporaryPassword: false }); // still signed in here

    const staff = await adult("Miss Eze");
    await auth.resetPassword(staff.id, "slip password 43");
    await auth.signIn(staff.email, "slip password 43");
    expect(await adultAccess()).toMatchObject({ ok: false, reason: "password" });
  });

  it("making an account for someone else leaves this browser signed in as it was", async () => {
    const head = await adult("Mr Bello");
    const made = { kind: "username" as const, identifier: `bola.${Date.now()}`, name: "Bola", password: "slip password 44", profileId: crypto.randomUUID() };
    expect(await auth.createAccountFor(made)).toEqual({ ok: true });
    expect(await auth.createAccountFor({ ...made, profileId: crypto.randomUUID() })).toEqual({ ok: false, reason: "taken" });
    expect((await auth.currentAccount())?.profileId).toBe(head.id);
    expect(await auth.accountForProfile(made.profileId)).toMatchObject({ role: "student", temporaryPassword: true });
  });

  it("a code works once, for what it was made for, until it runs out", async () => {
    const at = Date.now();
    const { code } = await createInvite({ grant: { kind: "guardian", childName: "Ada" }, createdBy: "ada", childId: "ada" }, at);
    expect(await lookAtInvite("staff", code, "x")).toMatchObject({ ok: false });
    expect(await lookAtInvite("guardian", code.toLowerCase(), "x")).toMatchObject({ ok: true, invite: { childId: "ada" } });
    const both = await Promise.all([spendInvite("guardian", code), spendInvite("guardian", code)]);
    expect(both.filter(Boolean)).toHaveLength(1);
    expect(await lookAtInvite("guardian", code, "x")).toMatchObject({ ok: false });
    const old = await createInvite({ grant: { kind: "guardian", childName: "Ada" }, createdBy: "ada", childId: "ada" }, at);
    expect(await spendInvite("guardian", old.code, at + 49 * 3_600_000)).toBeNull();
  });

  it("a child has at most four adults, however quickly they come", async () => {
    const childId = crypto.randomUUID();
    const said = await Promise.all([1, 2, 3, 4, 5, 6].map((i) => linkGuardian({ adultId: `adult-${i}-${childId}`, childId, via: "child", shares: null, consent: null })));
    expect(said.filter((s) => s === "linked")).toHaveLength(4);
    expect(await guardiansOf(childId)).toHaveLength(4);
  });

  it("a school's class follows its lists, and stays when the teacher goes", async () => {
    const head = await adult("Mrs Adeyemi");
    const { repo, klass, staff, listed } = await makeSchool("Harbour School", head);
    const ada = await student("Ada");
    const members = async () => (await classRepo().membersOf([(await repo.teaching({ classId: klass.id })).find((t) => t.roomId)!.roomId!])).map((m) => [m.profileId, m.name]);

    await repo.changeStudent(listed.id, { profileId: ada.id });
    await syncClass(repo, klass.id);
    expect((await repo.teaching({ classId: klass.id })).map((t) => [t.subjectKey, Boolean(t.roomId)])).toEqual([["maths", true], ["yoruba", false]]);
    expect(await members()).toEqual([]); // linked, but has not agreed yet
    await repo.changeStudent(listed.id, { agreedAt: now() });
    await syncClass(repo, klass.id);
    expect(await members()).toEqual([[ada.id, "Ada Obi"]]);
    await repo.changeStudent(listed.id, { name: "Adaeze Obi" });
    await syncClass(repo, klass.id);
    await syncClass(repo, klass.id);
    expect(await members()).toEqual([[ada.id, "Adaeze Obi"]]);

    const [room] = await classRepo().classesOf(head.id);
    expect(room).toMatchObject({ name: "SS2 Gold Mathematics", schoolId: repo.schoolId, joining: false });
    await record({ action: "password-reset", said: "Reset Ada's password", actor: head, aboutId: ada.id, schoolId: repo.schoolId });

    // The teacher deletes their account; the school keeps the class and the names.
    await deleteEverything(head.id);
    expect(await storesHolding(head.id)).toEqual([]);
    expect(await classRepo().getClass(room!.id)).toMatchObject({ teacherId: "" });
    expect(await repo.staffById(staff.id)).toMatchObject({ profileId: null, name: "Mrs Adeyemi", admin: false });
    expect((await repo.log())[0]).toMatchObject({ actorId: "", actorName: "Mrs Adeyemi" });

    // The student does; the school keeps the name on its list and nothing else.
    await deleteEverything(ada.id);
    expect(await storesHolding(ada.id)).toEqual([]);
    expect(await repo.studentById(listed.id)).toMatchObject({ profileId: null, agreedAt: null, name: "Adaeze Obi" });
  });

  it("a teacher from before schools keeps their classes, which go with them", async () => {
    const teacher = await oldTeacher("Mr Sani");
    expect(await teacherAccess()).toMatchObject({ ok: true });
    const made = await createClass(teacher.id, { name: "SS2 Gold", level: "secondary", classLevel: "SS2", subjectIds: ["sec.mathematics"] });
    expect(made.ok).toBe(true);
    await deleteEverything(teacher.id);
    expect(await classRepo().classesOf(teacher.id)).toEqual([]);
    expect(await childrenOf(teacher.id)).toEqual([]);
  });
});
