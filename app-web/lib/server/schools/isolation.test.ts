// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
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

/**
 * Two schools, and proof that neither can reach the other: every method of a school's repository is given the other
 * school's ids. A method added to `forSchool` without a line here fails the last test.
 */
describe("two schools", () => {
  useStoreMode("db");
  type Made = Awaited<ReturnType<typeof makeSchool>>;
  let unity: Made, crescent: Made, unityHead: Person, crescentHead: Person;
  let invite = "";
  const tried = new Set<string>();

  beforeAll(async () => {
    unityHead = await adult("Mrs Adeyemi");
    crescentHead = await adult("Mr Bello");
    unity = await makeSchool("Unity College", unityHead);
    crescent = await makeSchool("Crescent Academy", crescentHead);
    invite = (await createInvite({ grant: { kind: "staff", name: "Miss Eze", admin: false }, createdBy: crescentHead.id, schoolId: crescent.school.id })).id;
    await createInvite({ grant: { kind: "student", studentId: crescent.listed.id }, createdBy: crescentHead.id, schoolId: crescent.school.id });
    await createInvite({ grant: { kind: "guardian", childName: "Ada Obi" }, createdBy: crescentHead.id, schoolId: crescent.school.id, childId: "a-child" });
    await record({ action: "staff-invited", said: "Invited Miss Eze", actor: crescentHead, schoolId: crescent.school.id });
  });

  /** The whole of a school, to compare before and after. */
  const everything = async ({ repo }: Made) =>
    JSON.stringify([await repo.school(), await repo.staff({ left: true }), await repo.classes(), await repo.teaching(), await repo.students({ left: true }), await repo.openInvites(), await repo.log()]);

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
