// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ResultScheme } from "@/lib/domain/school-results/types";
import { adult, makeSchool, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const { schoolAccess } = await import("./access");
const { parentAccess, ownerAccess } = await import("@/lib/server/adults/access");
const { linkGuardian, unlinkGuardian } = await import("@/lib/server/adults/guardians");
const { createInvite } = await import("./invites");
const { record } = await import("./log");

const DAY = "2026-10-05";
const SCHEME: ResultScheme = { id: "all", name: "All", levels: ["SS2"], parts: [{ key: "exam", name: "Exam", max: 100 }], bands: [{ grade: "P", min: 0, remark: "Pass" }], positions: false, comparisons: false, ratings: [] };

/**
 * Two schools, and proof that neither can reach the other: every method of a school's repository is given the other
 * school's ids. A method added to `forSchool` without a line here fails the last test.
 */
describe("two schools", () => {
  useStoreMode("db");
  type Made = Awaited<ReturnType<typeof makeSchool>>;
  let unity: Made, crescent: Made, unityHead: Person, crescentHead: Person;
  let invite = "", sheet = "", notice = "";
  const tried = new Set<string>();
  const TERM = { from: "2026-09-01", to: "2026-12-31" };

  beforeAll(async () => {
    unityHead = await adult("Mrs Adeyemi");
    crescentHead = await adult("Mr Bello");
    unity = await makeSchool("Unity College", unityHead);
    crescent = await makeSchool("Crescent Academy", crescentHead);
    invite = (await createInvite({ grant: { kind: "staff", name: "Miss Eze", admin: false }, createdBy: crescentHead.id, schoolId: crescent.school.id })).id;
    await createInvite({ grant: { kind: "student", studentId: crescent.listed.id }, createdBy: crescentHead.id, schoolId: crescent.school.id });
    await createInvite({ grant: { kind: "guardian", childName: "Ada Obi" }, createdBy: crescentHead.id, schoolId: crescent.school.id, childId: "a-child" });
    sheet = (await crescent.repo.openSheet({ classId: crescent.klass.id, year: "2026/2027", term: 0, scheme: SCHEME })).id;
    await crescent.repo.putScores(sheet, "maths", [{ studentId: crescent.listed.id, marks: { exam: 50 } }]);
    await crescent.repo.putNotes(sheet, [{ studentId: crescent.listed.id, notes: { teacherComment: "Works hard" } }]);
    await crescent.repo.putRegister({ classId: crescent.klass.id, day: DAY, marks: { [crescent.listed.id]: "here" }, takenBy: crescent.staff.id });
    notice = (await crescent.repo.addNotice({ title: "Closing day", body: "School closes on Friday.", audience: { who: "parents", classIds: [] }, byName: "Mr Bello" })).id;
    await crescent.repo.markRead(notice, "a-parent");
    await record({ action: "staff-invited", said: "Invited Miss Eze", actor: crescentHead, schoolId: crescent.school.id });
  });

  /** The whole of a school, to compare before and after. */
  const everything = async ({ repo }: Made) =>
    JSON.stringify([await repo.school(), await repo.staff({ left: true }), await repo.classes(), await repo.teaching(), await repo.students({ left: true }), await repo.openInvites(), await repo.log(), await repo.sheets(), await repo.scores({ sheetIds: [sheet] }), await repo.cards(sheet), await repo.registers(TERM), await repo.notices({ withdrawn: true }), [...(await repo.noticeReads())]]);

  it("reads nothing of the other's", async () => {
    const mine = unity.repo;
    const reads = {
      school: async () => (await mine.school())?.id === unity.school.id,
      staff: async () => (await mine.staff({ left: true })).every((s) => s.schoolId === unity.school.id),
      staffById: async () => (await mine.staffById(crescent.staff.id)) === null,
      staffByProfile: async () => (await mine.staffByProfile(crescentHead.id)) === null,
      classes: async () => (await mine.classes()).every((c) => c.schoolId === unity.school.id),
      classById: async () => (await mine.classById(crescent.klass.id)) === null,
      teaching: async () => (await mine.teaching({ classId: crescent.klass.id })).length + (await mine.teaching({ staffId: crescent.staff.id })).length === 0,
      students: async () => (await mine.students({ classId: crescent.klass.id, left: true })).length === 0,
      studentById: async () => (await mine.studentById(crescent.listed.id)) === null,
      openInvites: async () => (await mine.openInvites()).length === 0,
      log: async () => (await mine.log()).length === 0,
      hasRecords: async () => !(await mine.hasRecords({ classId: crescent.klass.id })) && !(await mine.hasRecords({ studentId: crescent.listed.id })),
      sheets: async () => (await mine.sheets()).length + (await mine.sheets({ classId: crescent.klass.id })).length === 0,
      sheetById: async () => (await mine.sheetById(sheet)) === null,
      scores: async () => (await mine.scores({ sheetIds: [sheet] })).length === 0,
      cards: async () => (await mine.cards(sheet)).length === 0,
      registers: async () => (await mine.registers({ ...TERM, classId: crescent.klass.id })).length + (await mine.registers(TERM)).length === 0,
      registersOf: async () => (await mine.registersOf(crescent.listed.id, TERM)).length === 0,
      notices: async () => (await mine.notices({ withdrawn: true })).length === 0,
      noticeReads: async () => (await mine.noticeReads()).size === 0,
      readBy: async () => (await mine.readBy("a-parent")).size === 0,
    };
    for (const [name, safe] of Object.entries(reads)) {
      tried.add(name);
      expect(await safe(), name).toBe(true);
    }
  });

  it("changes nothing of the other's", async () => {
    const mine = unity.repo;
    const before = await everything(crescent);
    const writes: Record<string, () => Promise<unknown>> = {
      changeSchool: () => mine.changeSchool({ town: "Kano City" }),
      addStaff: () => mine.addStaff({ profileId: unityHead.id, name: "Mrs Adeyemi", admin: true }),
      changeStaff: () => mine.changeStaff(crescent.staff.id, { admin: false }),
      addClass: () => mine.addClass({ level: "SS3", arm: "" }),
      changeClass: () => mine.changeClass(crescent.klass.id, { arm: "Mine" }),
      removeClass: () => mine.removeClass(crescent.klass.id),
      setTeaching: () => mine.setTeaching({ classId: crescent.klass.id, subjectKey: "maths", staffId: null }),
      addTeaching: () => mine.addTeaching([{ classId: crescent.klass.id, subjectKey: "physics" }]),
      changeTeaching: () => mine.changeTeaching(crescent.maths.id, { roomId: "stolen" }),
      removeTeaching: () => mine.removeTeaching(crescent.maths.id),
      addStudents: () => mine.addStudents([{ classId: crescent.klass.id, name: "Planted", admissionNo: null }]),
      changeStudent: () => mine.changeStudent(crescent.listed.id, { name: "Changed" }),
      changeStudents: () => mine.changeStudents([crescent.listed.id], { classId: null, leftAt: new Date().toISOString() }),
      claimStudent: async () => expect(await mine.claimStudent(crescent.listed.id, "stolen")).toBe(false),
      dropSlipCodes: () => mine.dropSlipCodes(crescent.listed.id, "a-child"),
      repointParentCodes: () => mine.repointParentCodes("a-child", "another"),
      removeStudents: () => mine.removeStudents([crescent.listed.id]),
      dropInvite: () => mine.dropInvite(invite),
      openSheet: () => mine.openSheet({ classId: crescent.klass.id, year: "2026/2027", term: 0, scheme: SCHEME }),
      changeSheet: async () => expect(await mine.changeSheet(sheet, { status: "published" })).toBe(false),
      putScores: () => mine.putScores(sheet, "maths", [{ studentId: crescent.listed.id, marks: { exam: 1 } }]),
      putNotes: () => mine.putNotes(sheet, [{ studentId: crescent.listed.id, notes: { teacherComment: "Changed" } }]),
      putCards: () => mine.putCards(sheet, [{ studentId: crescent.listed.id, card: {} as never }]),
      putRegister: () => mine.putRegister({ classId: crescent.klass.id, day: DAY, marks: {}, takenBy: unity.staff.id }),
      addNotice: () => mine.addNotice({ title: "Ours", body: "Ours", audience: { who: "staff", classIds: [] }, byName: "Mrs Adeyemi" }),
      withdrawNotice: async () => expect(await mine.withdrawNotice(notice)).toBe(false),
      markRead: () => mine.markRead(notice, "somebody"),
    };
    for (const [name, write] of Object.entries(writes)) {
      tried.add(name);
      await write().catch(() => undefined); // the database refuses some outright; what counts is what is left
      expect(await everything(crescent), name).toBe(before);
    }
  });

  it("the database refuses a row that would join them", async () => {
    await expect(unity.repo.setTeaching({ classId: unity.klass.id, subjectKey: "maths", staffId: crescent.staff.id })).rejects.toThrow();
    await expect(unity.repo.changeClass(unity.klass.id, { classTeacherId: crescent.staff.id })).rejects.toThrow();
    await expect(unity.repo.changeStudent(unity.listed.id, { classId: crescent.klass.id })).rejects.toThrow();
  });

  it("keeps two columns typed at once, and won't delete a class or name with records", async () => {
    const { repo, klass, listed } = crescent;
    await repo.putScores(sheet, "maths", [{ studentId: listed.id, marks: { test: 12 } }]);
    expect((await repo.scores({ sheetIds: [sheet], subjectKey: "maths" }))[0]!.marks).toEqual({ exam: 50, test: 12 });
    await repo.putNotes(sheet, [{ studentId: listed.id, notes: { headComment: "Well done" } }]);
    expect((await repo.cards(sheet))[0]!.notes).toEqual({ teacherComment: "Works hard", headComment: "Well done" });
    expect(await repo.hasRecords({ classId: klass.id })).toBe(true);
    expect(await repo.hasRecords({ studentId: listed.id })).toBe(true);
    await expect(repo.removeStudents([listed.id])).rejects.toThrow();
    const empty = await repo.addClass({ level: "SS1", arm: "" });
    if (empty === "taken") throw new Error("taken");
    await repo.openSheet({ classId: empty.id, year: "2026/2027", term: 0, scheme: SCHEME });
    expect(await repo.removeClass(empty.id)).toBe(true); // a sheet nobody wrote in goes with it
  });

  it("tried every method there is", () => {
    const methods = Object.entries(unity.repo).filter(([, value]) => typeof value === "function").map(([name]) => name);
    expect(methods.filter((name) => !tried.has(name))).toEqual([]);
  });

  it("the front door: staff in, everyone else told there is no such page", async () => {
    const ada = await student("Ada");
    const parent = await adult("Mr Obi");
    await unityHead.enter();
    expect(await schoolAccess(unity.school.id, "admin-approved")).toMatchObject({ ok: true, staff: { admin: true } });
    expect(await schoolAccess(crescent.school.id)).toMatchObject({ ok: false, reason: "not-found" });
    expect(await schoolAccess("no-such-school")).toMatchObject({ ok: false, reason: "not-found" });
    expect(await ownerAccess()).toEqual({ ok: false });

    await crescent.repo.addStaff({ profileId: parent.id, name: "Mr Obi", admin: false });
    await parent.enter();
    expect(await schoolAccess(crescent.school.id)).toMatchObject({ ok: true });
    expect(await schoolAccess(crescent.school.id, "admin")).toMatchObject({ ok: false, reason: "not-admin" });
    const [row] = (await crescent.repo.staff()).filter((s) => s.profileId === parent.id);
    await crescent.repo.changeStaff(row!.id, { leftAt: new Date().toISOString() });
    expect(await schoolAccess(crescent.school.id)).toMatchObject({ ok: false, reason: "not-found" }); // at once

    expect(await parentAccess(ada.id)).toMatchObject({ ok: false, reason: "not-found" });
    await linkGuardian({ adultId: parent.id, childId: ada.id, via: "child", shares: null, consent: null });
    expect(await parentAccess(ada.id)).toMatchObject({ ok: true, child: { id: ada.id } });
    await unlinkGuardian(parent.id, ada.id);
    expect(await parentAccess(ada.id)).toMatchObject({ ok: false, reason: "not-found" });

    await ada.enter();
    expect(await schoolAccess(unity.school.id)).toMatchObject({ ok: false, reason: "student" });
    expect(await parentAccess(ada.id)).toMatchObject({ ok: false, reason: "student" });
  });
});
