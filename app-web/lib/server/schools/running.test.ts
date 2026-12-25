// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { NO_TEACHER, type ClassTest } from "@/lib/domain/classes/types";
import { adult, makeSchool, oldTeacher, student, PASSWORD, type Person } from "@/tests/helpers/school";
import { clearTestCookies } from "@/tests/helpers/cookie-jar";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const { schoolAccess } = await import("./access");
const classes = await import("./classes");
const people = await import("./staff");
const { acceptStaffInvite, lookAtStaffInvite } = await import("./staff-invite");
const { foundSchool, saveCalendar, saveDetails, saveLetterhead, saveLogo } = await import("./found");
const { answerSchool, ownersList } = await import("./owner");
const { forSchool, workplacesOf } = await import("./repo");
const { signUpAnd } = await import("@/lib/server/adults/sign-up-and");
const { signIn, currentAccount } = await import("@/lib/server/auth");
const { classRepo } = await import("@/lib/server/classes/store");
const { teacherAccess } = await import("@/lib/server/classes/access");

type Made = Awaited<ReturnType<typeof makeSchool>>;
const failure = (result: { ok: boolean; message?: string }) => (result.ok ? "it worked" : result.message);
const anyTest = (classId: string, teacherId: string): ClassTest => ({ id: crypto.randomUUID(), classId, teacherId, title: "Quadratics", subjectId: "sec.mathematics", subtopicIds: [], questionIds: [], minutes: 10, status: "draft", createdAt: new Date().toISOString() }) as unknown as ClassTest;

describe("running a school", () => {
  useStoreMode("db");
  let head: Person, bello: Person, eze: Person, unity: Made;

  /** What the head's own browser would be let do. */
  const asHead = async () => {
    await head.enter();
    const pass = await schoolAccess(unity.school.id, "admin");
    if (!pass.ok) throw new Error(pass.message);
    return pass;
  };
  const invite = async (input: Parameters<typeof people.inviteStaff>[1]) => {
    const made = await people.inviteStaff(await asHead(), input);
    if (!made.ok) throw new Error(made.message);
    return made.code;
  };
  const said = async () => (await unity.repo.log(5)).map((l) => l.said);

  beforeAll(async () => {
    head = await adult("Mrs Adeyemi");
    bello = await adult("Mr Bello");
    eze = await oldTeacher("Miss Eze");
    unity = await makeSchool("Unity College", head);
  });

  it("makes classes from ticks, with the level's subjects, and never twice", async () => {
    const pass = await asHead();
    expect(await classes.addClasses(pass, ["SS2", "JSS1"], "Gold, Blue")).toEqual({ ok: true, added: 3 });
    const all = await unity.repo.classes();
    expect(all).toHaveLength(4);
    const blue = all.find((c) => c.level === "SS2" && c.arm === "Blue")!;
    expect((await unity.repo.teaching({ classId: blue.id })).map((t) => t.subjectKey).sort()).toEqual(["maths", "yoruba"]);
    expect(failure(await classes.addClasses(pass, ["SS2"], "gold"))).toContain("already has all");
    expect(failure(await classes.renameClass(pass, blue.id, "GOLD"))).toContain("already a class called SS2 G");
    expect(await classes.renameClass(pass, blue.id, "Silver")).toEqual({ ok: true });
  });

  it("invites someone with their classes, once, and a wrong or used code says nothing about why", async () => {
    const code = await invite({ name: "Mr Bello", admin: false, teaches: [{ classId: unity.klass.id, subjectKey: "maths" }], classTeacherOf: unity.klass.id });
    // The head teaches it now, so it is theirs until handed over: an invitation never takes a class from anyone.
    const look = await lookAtStaffInvite(code, "203.0.113.9");
    expect(look).toMatchObject({ ok: true, invitation: { name: "Mr Bello", from: "Mrs Adeyemi", school: { name: "Unity College" }, as: "class teacher of SS2 Gold and teaching Mathematics to SS2 Gold" } });
    expect(await acceptStaffInvite(code, bello)).toEqual({ ok: true, schoolId: unity.school.id, admin: false });
    expect((await unity.repo.teaching({ classId: unity.klass.id })).find((t) => t.subjectKey === "maths")!.staffId).toBe(unity.staff.id);
    expect((await unity.repo.classById(unity.klass.id))!.classTeacherId).toBe((await unity.repo.staffByProfile(bello.id))!.id);
    const again = failure(await lookAtStaffInvite(code, "203.0.113.9"));
    expect(again).toBe(failure(await lookAtStaffInvite("CFHKMRWXY2", "203.0.113.9")));
    expect(failure(await acceptStaffInvite(code, eze))).toBe(again);
    // Someone already there doesn't use one up by opening it.
    const spare = await invite({ name: "Someone", admin: false });
    expect(failure(await acceptStaffInvite(spare, bello))).toContain("already work at");
    expect((await lookAtStaffInvite(spare, "203.0.113.10")).ok).toBe(true);
  });

  it("stops a code being guessed", async () => {
    const answers: string[] = [];
    for (let i = 0; i < 14; i += 1) answers.push(failure(await lookAtStaffInvite("CFHKMRWXY2", "203.0.113.77"))!);
    expect(answers.at(-1)).toContain("lot of tries");
  });

  it("a cancelled or replaced invitation is dead at once", async () => {
    const code = await invite({ name: "Mr Lost", admin: false });
    const open = (await unity.repo.openInvites()).find((i) => i.grant.kind === "staff" && i.grant.name === "Mr Lost")!;
    const fresh = await people.replaceInvite(await asHead(), open.id);
    if (!fresh.ok) throw new Error(fresh.message);
    expect((await lookAtStaffInvite(code, "203.0.113.11")).ok).toBe(false);
    expect((await lookAtStaffInvite(fresh.code, "203.0.113.11")).ok).toBe(true);
    const now = (await unity.repo.openInvites()).find((i) => i.grant.kind === "staff" && i.grant.name === "Mr Lost")!;
    expect(await people.cancelInvite(await asHead(), now.id)).toEqual({ ok: true });
    expect((await lookAtStaffInvite(fresh.code, "203.0.113.11")).ok).toBe(false);
  });

  it("hands a class over with its tests, and the earlier teacher loses it at once", async () => {
    const pass = await asHead();
    const theirs = (await unity.repo.staffByProfile(bello.id))!;
    // Taken up by the head, who sets a test.
    await classes.setTeacher(pass, unity.klass.id, "maths", theirs.id);
    await classes.setTeacher(pass, unity.klass.id, "maths", unity.staff.id);
    const [room] = await classRepo().classesOf(head.id);
    await classRepo().insertTest(anyTest(room!.id, head.id));
    expect(await classes.setTeacher(pass, unity.klass.id, "maths", theirs.id)).toEqual({ ok: true });
    expect(await classRepo().classesOf(head.id)).toEqual([]);
    expect((await classRepo().classesOf(bello.id)).map((r) => r.id)).toEqual([room!.id]);
    expect(await classRepo().testsOf([room!.id])).toHaveLength(1);
    expect(await said()).toContain("Gave SS2 Gold Mathematics to Mr Bello, who takes over from Mrs Adeyemi");
    expect(failure(await classes.setTeacher(pass, unity.klass.id, "maths", crypto.randomUUID()))).toContain("no longer works here");
  });

  it("puts a subject's tests away and brings them back; asks before the table does it", async () => {
    const pass = await asHead();
    const [room] = await classRepo().classesOf(bello.id);
    expect(await classes.saveSubjects(pass, [{ key: "maths", name: "Mathematics", taught: false, levels: {} }], false)).toEqual({ ok: false, ask: ["SS2 Gold Mathematics: taught by Mr Bello, 1 test"] });
    expect(await classRepo().classesOf(bello.id)).toHaveLength(1);
    expect(await classes.removeClassSubject(pass, unity.klass.id, "maths")).toEqual({ ok: true });
    expect(await classRepo().classesOf(bello.id)).toEqual([]);
    expect((await classRepo().getClass(room!.id))!.teacherId).toBe(NO_TEACHER);
    await classes.addClassSubjects(pass, unity.klass.id, ["maths"]);
    await classes.setTeacher(pass, unity.klass.id, "maths", (await unity.repo.staffByProfile(bello.id))!.id);
    expect((await classRepo().classesOf(bello.id)).map((r) => r.id)).toEqual([room!.id]);
  });

  it("never deletes a class with students, nor more tests than it said", async () => {
    const pass = await asHead();
    expect(failure(await classes.removeClass(pass, unity.klass.id, 5))).toContain("1 student is still in SS2 Gold");
    const other = (await unity.repo.classes()).find((c) => c.arm === "Silver")!;
    await classes.setTeacher(pass, other.id, "maths", unity.staff.id);
    const [room] = await classRepo().classesOf(head.id);
    await classRepo().insertTest(anyTest(room!.id, head.id));
    expect(failure(await classes.removeClass(pass, other.id, 0))).toContain("has 1 test now");
    expect(await classes.removeClass(pass, other.id, 1)).toEqual({ ok: true });
    expect(await unity.repo.classById(other.id)).toBeNull();
    expect(await classRepo().classesOf(head.id)).toEqual([]);
  });

  it("always keeps an administrator, and one who stops can't let themselves back in", async () => {
    const pass = await asHead();
    const theirs = (await unity.repo.staffByProfile(bello.id))!;
    expect(failure(await people.setAdmin(pass, unity.staff.id, false))).toContain("must always have an administrator");
    expect(failure(await people.endAccess(pass, unity.staff.id, null))).toContain("must always have an administrator");
    expect(await people.departuresOf(head.id)).toMatchObject([{ outcome: "blocked" }]);
    expect(failure(await people.leaveSchools(head.id))).toContain("only administrator of Unity College");
    expect(await people.setAdmin(pass, theirs.id, true)).toEqual({ ok: true });
    await bello.enter();
    const bellos = await schoolAccess(unity.school.id, "admin");
    if (!bellos.ok) throw new Error(bellos.message);
    const back = await people.inviteStaff(bellos, { name: "Me Again", admin: true });
    expect(await people.setAdmin(await asHead(), theirs.id, false)).toEqual({ ok: true });
    expect(back.ok && (await lookAtStaffInvite(back.code, "203.0.113.12")).ok).toBe(false);
  });

  it("ends someone's access at once, handing on what they did, whether they are sent away or delete their account", async () => {
    const code = await invite({ name: "Miss Eze", admin: false });
    await acceptStaffInvite(code, eze);
    const miss = (await unity.repo.staffByProfile(eze.id))!;
    expect(await people.endAccess(await asHead(), (await unity.repo.staffByProfile(bello.id))!.id, miss.id)).toEqual({ ok: true });
    await bello.enter();
    expect(await schoolAccess(unity.school.id)).toMatchObject({ ok: false, reason: "not-found" });
    expect((await teacherAccess()).ok).toBe(false);
    expect(await classRepo().classesOf(eze.id)).toHaveLength(1);
    expect((await unity.repo.classById(unity.klass.id))!.classTeacherId).toBe(miss.id);
    expect(await people.leaveSchools(eze.id)).toEqual({ ok: true });
    expect(await classRepo().classesOf(eze.id)).toEqual([]);
    expect((await unity.repo.teaching({ classId: unity.klass.id })).find((t) => t.subjectKey === "maths")!.staffId).toBeNull();
    expect((await said())[0]).toContain("Miss Eze no longer works here. Nobody has these yet");
    // Coming back is another invitation, not the old place still open.
    expect((await acceptStaffInvite(await invite({ name: "Mr Bello", admin: false }), bello)).ok).toBe(true);
    expect((await unity.repo.staff()).filter((s) => s.profileId === bello.id)).toHaveLength(1);
  });

  it("keeps a school's facts straight, and writes down each change", async () => {
    const pass = await asHead();
    expect(await saveDetails(pass, { name: "Unity College", region: "Atlantis", town: "Kano", phone: "123" })).toMatchObject({ ok: false, errors: { region: expect.any(String), phone: expect.any(String) } });
    expect(await saveDetails(pass, { name: "Unity College", region: "Kano", town: "Dala", phone: "08031234567" })).toEqual({ ok: true });
    expect((await said())[0]).toBe("Changed the school's town from Kano to Dala");
    expect((await saveCalendar(pass, { year: "2026/2027", term: 1, startsOn: "2027-01-11", endsOn: "2027-04-09" })).ok).toBe(true);
    const top = { motto: " Light and  truth ", address: "14 Palace Road", email: "office@unity.example", showPhone: true };
    expect(await saveLetterhead(pass, { ...top, email: "office at unity" })).toEqual({ ok: false, errors: { email: expect.any(String) } });
    expect(await saveLetterhead(await asHead(), top)).toEqual({ ok: true });
    // The number follows the school's own when that changes.
    await saveDetails(await asHead(), { name: "Unity College", region: "Kano", town: "Dala", phone: "08039999999" });
    expect((await unity.repo.school())!.letterhead).toEqual({ motto: "Light and truth", address: "14 Palace Road", email: "office@unity.example", phone: "08039999999" });
    expect((await saveLogo(pass, "<svg onload=alert(1)>")).ok).toBe(false);
    expect((await unity.repo.school())!.logo).toBeNull();
  });

  it("signs a school up whole or not at all, and only the owner opens it", async () => {
    const details = { name: "Crescent College", region: "Katsina", town: "Katsina", phone: "0803 555 0142" };
    const who = (identifier: string) => ({ name: "Mrs Sani", identifier, password: PASSWORD, terms: true, country: "NG" });
    clearTestCookies();
    const failed = await signUpAnd(who("sani.half@example.com"), async () => ({ ok: false as const, message: "No." }));
    expect(failed.ok).toBe(false);
    expect(await currentAccount()).toBeNull();
    expect((await signIn("sani.half@example.com", PASSWORD)).ok).toBe(false);

    clearTestCookies();
    const made = await signUpAnd(who("sani@example.com"), (sani) => foundSchool(sani, details, "NG", "Principal"));
    if (!made.ok) throw new Error(JSON.stringify(made.errors));
    expect(await schoolAccess(made.schoolId, "admin")).toMatchObject({ ok: true });
    expect(await schoolAccess(made.schoolId, "admin-approved")).toMatchObject({ ok: false, reason: "waiting" });
    const { waiting } = await ownersList();
    expect(waiting).toMatchObject([{ school: { id: made.schoolId }, by: { name: "Mrs Sani", said: "Signed the school up as Principal" } }]);
    const owner = { id: head.id, name: "Owner" };
    expect(await answerSchool(owner, made.schoolId, "refused")).toEqual({ ok: true });
    expect(await schoolAccess(made.schoolId)).toMatchObject({ ok: false, reason: "not-found" });
    expect(await answerSchool(owner, made.schoolId, "approved")).toEqual({ ok: true });
    expect(failure(await answerSchool(owner, made.schoolId, "refused"))).toContain("answered already");
    expect((await schoolAccess(made.schoolId, "admin-approved")).ok).toBe(true);
    // The only one there, with nobody on the lists: the school closes with the account.
    const [sani] = await forSchool(made.schoolId).staff();
    expect(await people.leaveSchools(sani!.profileId!)).toEqual({ ok: true });
    expect((await forSchool(made.schoolId).school())!.status).toBe("closed");
    expect((await workplacesOf(sani!.profileId!)).length).toBe(0);
  });

  it("counts only students still there who did something lately", async () => {
    const ada = await student("Ada");
    const { appendEvidence } = await import("@/lib/server/evidence/store");
    await unity.repo.changeStudent(unity.listed.id, { profileId: ada.id });
    const active = async () => (await ownersList()).approved.find((s) => s.school.id === unity.school.id);
    expect(await active()).toMatchObject({ students: 1, active: 0 });
    await appendEvidence(ada.id, [{ k: "tutor", at: new Date().toISOString(), mode: "explain" }]);
    expect(await active()).toMatchObject({ students: 1, active: 1 });
    expect((await ownersList(Date.now() + 40 * 24 * 60 * 60 * 1000)).approved.find((s) => s.school.id === unity.school.id)).toMatchObject({ active: 0 });
  });
});
