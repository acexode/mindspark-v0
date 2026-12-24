// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { adult, PASSWORD, type Person } from "@/tests/helpers/school";
import type { Slip } from "@/lib/server/school-lists/slips";
import { useStoreMode } from "@/tests/helpers/store-modes";

/**
 * A made-up school from the day it signs up to the day a parent reads a mark, through the functions the pages call.
 * FULL_SCHOOL=1 runs it at its real size (300 students, 20 teachers, about three minutes); the suite runs a small one.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 1_200_000, hookTimeout: 120_000 });
const FULL = process.env.FULL_SCHOOL === "1";
const [STUDENTS, TEACHERS] = FULL ? [300, 20] : [24, 4];

const { foundSchool } = await import("@/lib/server/schools/found");
const { answerSchool, ownersList } = await import("@/lib/server/schools/owner");
const { schoolAccess } = await import("@/lib/server/schools/access");
const { addClasses, saveSubjects, setTeacher, setClassTeacher } = await import("@/lib/server/schools/classes");
const { inviteStaff, endAccess } = await import("@/lib/server/schools/staff");
const { acceptStaffInvite } = await import("@/lib/server/schools/staff-invite");
const { listAccess } = await import("@/lib/server/school-lists/access");
const { addNames } = await import("@/lib/server/school-lists/add");
const { startSlips, makeSlips, SLIPS_AT_ONCE } = await import("@/lib/server/school-lists/slips");
const { agreeToSchool, toAgree } = await import("@/lib/server/school-lists/join");
const { signIn } = await import("@/lib/server/auth");
const { classRepo } = await import("@/lib/server/classes/store");
const { createTest, setTest, closeTestNow, classFor } = await import("@/lib/server/classes/teacher");
const { testSubject } = await import("@/lib/server/classes/bank");
const { startTest, runningPaper, handIn, myClasses } = await import("@/lib/server/classes/sitting");
const { testResults } = await import("@/lib/server/classes/results");
const { acceptFamilyCode } = await import("@/lib/server/family/link");
const { familyCards } = await import("@/lib/server/family/view");
const { studentAccess } = await import("@/lib/server/school-lists/access");
const { adultRecord } = await import("@/lib/server/adults/access");
const { accountForProfile } = await import("@/lib/server/auth");
const { childView } = await import("@/lib/server/family/view");
const { guardianLink } = await import("@/lib/server/adults/guardians");
const { childFor, calledName } = await import("@/lib/server/adults/child");

const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(`refused: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};
const FIRST = ["Amina", "Chidi", "Tobi", "Efe", "Zainab", "Ngozi", "Musa", "Ifeoma", "Sadiq", "Bisi", "Emeka", "Halima", "Kunle", "Ada", "Yusuf", "Funke", "Uche", "Aisha", "Segun", "Nkechi"];
const LAST = ["Bello", "Okafor", "Adeyemi", "Oghene", "Danladi", "Eze", "Obi", "Lawal", "Akande", "Nwosu", "Sani", "Etim", "Garba", "Ojo", "Umar"];
const nameOf = (i: number) => `${LAST[Math.floor(i / FIRST.length) % LAST.length]} ${FIRST[i % FIRST.length]}`;

describe("a whole school", () => {
  useStoreMode("db");

  it(`signs up, brings in ${TEACHERS} teachers and ${STUDENTS} students, sets a test, and a parent reads the mark`, async () => {
    const began = Date.now();
    const said = (what: string) => FULL && console.log(`${((Date.now() - began) / 1000).toFixed(0)} s: ${what}`);
    const owner = await adult("Mindspark Owner");
    const head = await adult("Mrs Adeyemi");

    /* Signs up, and can do nothing with students until we have phoned. */
    const { schoolId } = ok(await foundSchool(head, { name: "Harmattan College", region: "Kano", town: "Kano", phone: "08031234567" }, "NG", "Principal"));
    await head.enter();
    expect(await listAccess(schoolId)).toMatchObject({ ok: false });
    ok(await answerSchool(owner, schoolId, "approved"));
    const boss = async () => {
      await head.enter();
      return ok(await schoolAccess(schoolId, "admin-approved"));
    };

    /* Classes and subjects. */
    ok(await addClasses(await boss(), ["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"], "Gold, Silver"));
    const levels = Object.fromEntries(["JSS1", "JSS2", "JSS3", "SS1", "SS2", "SS3"].map((l) => [l, true]));
    const senior = { JSS1: false, JSS2: false, JSS3: false, SS1: true, SS2: true, SS3: true };
    expect(
      await saveSubjects(await boss(), [
        { subjectId: "sec.mathematics", name: "Mathematics", taught: true, levels },
        { subjectId: "sec.english", name: "English", taught: true, levels },
        { subjectId: "sec.physics", name: "Physics", taught: true, levels: senior },
        { name: "Civic Education", taught: true, levels },
      ], true),
    ).toMatchObject({ ok: true });
    const { repo } = await boss();
    const classes = await repo.classes();
    expect(classes).toHaveLength(12);

    /* Teachers come by invitation. */
    const teachers: Person[] = [];
    for (let i = 0; i < TEACHERS; i++) {
      const them = await adult(`Teacher ${LAST[i % LAST.length]} ${FIRST[i % FIRST.length]}`);
      const invite = ok(await inviteStaff(await boss(), { name: them.name, admin: false }));
      ok(await acceptStaffInvite(invite.code, them));
      expect(await acceptStaffInvite(invite.code, them)).toMatchObject({ ok: false }); // once only
      teachers.push(them);
    }
    const pass = await boss();
    const staff = await repo.staff();
    const staffOf = (p: Person) => staff.find((s) => s.profileId === p.id)!.id;
    const lessons = await repo.teaching();
    for (const [i, t] of lessons.entries()) ok(await setTeacher(pass, t.classId, t.subjectKey, staffOf(teachers[i % TEACHERS]!)));
    for (const [i, c] of classes.entries()) ok(await setClassTeacher(pass, c.id, staffOf(teachers[i % TEACHERS]!)));
    said("classes and teachers");

    /* The list, then a log-in for each. */
    await head.enter();
    const list = ok(await listAccess(schoolId));
    ok(await addNames(list, Array.from({ length: STUDENTS }, (_, i) => ({ name: nameOf(i), classId: classes[i % classes.length]!.id, admissionNo: `HC/${i + 1}` }))));
    const listed = await repo.students();
    expect(listed).toHaveLength(STUDENTS);
    ok(await startSlips(list, STUDENTS, true));
    const slips: Slip[] = [];
    for (let i = 0; i < STUDENTS; i += SLIPS_AT_ONCE) slips.push(...ok(await makeSlips(list, listed.slice(i, i + SLIPS_AT_ONCE).map((s) => s.id), false)).results.map((r) => ok(r).slip));
    expect(new Set(slips.map((s) => s.username)).size).toBe(STUDENTS);
    said("list and log-ins");

    /* One class takes a Mathematics test. */
    const klass = classes.find((c) => c.level === "SS2" && c.arm === "Gold")!;
    const lesson = (await repo.teaching({ classId: klass.id })).find((t) => t.subjectKey === "mathematics")!;
    const teacher = teachers.find((t) => staffOf(t) === lesson.staffId)!;
    const room = lesson.roomId!;
    const inClass = (await repo.students()).filter((s) => s.classId === klass.id);
    expect(inClass).toHaveLength(Math.ceil((STUDENTS - classes.indexOf(klass)) / classes.length));
    const [first] = inClass;
    const slipOf = (id: string) => slips.find((s) => s.studentId === id)!;
    expect(await signIn(slipOf(first!.id).username, slipOf(first!.id).password)).toMatchObject({ ok: true, profileId: first!.profileId });
    for (const s of inClass) {
      expect(await toAgree(s.profileId!)).toHaveLength(1);
      ok(await agreeToSchool(s.profileId!, schoolId, s.name));
    }
    const topics = testSubject("sec.mathematics", "SS2")!.subject.topics.flatMap((t) => t.subtopics.map((x) => x.id)).slice(0, 4);
    const made = ok(await createTest(teacher.id, room, { title: "First test", subjectId: "sec.mathematics", subtopicIds: topics, count: 5 }));
    const now = Date.now();
    ok(await setTest(teacher.id, made.id, { minutes: 20, opensAt: null, closesAt: now + 3_600_000 }));
    for (const s of inClass) {
      ok(await startTest(s.profileId!, made.id));
      const paper = (await runningPaper(s.profileId!, made.id))!;
      expect(JSON.stringify(paper)).not.toMatch(/correctOptionId|explanation/);
      expect(await handIn(s.profileId!, made.id, Object.fromEntries(paper.questions.map((q) => [q.id, "a"])), [])).toMatchObject({ ok: true });
    }
    said("test taken");

    /* A parent uses the code on the slip. Until the test closes there is no mark to see. */
    const mum = await adult("Mrs Parent");
    const record = await adultRecord((await accountForProfile(mum.id))!);
    const childId = first!.profileId!;
    ok(await acceptFamilyCode(record, slipOf(first!.id).parentCode, true));
    const view = async () => childView((await childFor(childId))!, (await guardianLink(mum.id, childId))!);
    expect((await view()).tests).toEqual([]);
    ok(await closeTestNow(teacher.id, made.id));
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 60_000 }); // answers come out half a minute after it closes
    const [mark] = (await view()).tests;
    expect(mark).toMatchObject({ title: "First test", total: 5 });
    const { analysis } = await testResults((await classRepo().testsOf([room]))[0]!);
    expect(JSON.stringify(analysis)).toContain(first!.name);
    expect((await familyCards(record)).map((c) => c.place)).toEqual(["SS2, Harmattan College"]);

    expect((await view()).days!.studied).toBe(1); // the test counts as study before the student is back
    expect((await view()).name).toBe(first!.name); // surname first on the list, so never cut
    expect(await calledName(childId, "Halima Lawal")).toBe("Halima");

    /* Nobody sees past their own part. */
    const outsider = teachers.find((t) => t.id !== teacher.id && staffOf(t) !== klass.classTeacherId)!;
    expect(await classFor(outsider.id, room)).toBeNull();
    await mum.enter();
    expect(await schoolAccess(schoolId)).toMatchObject({ ok: false });
    expect(await studentAccess(schoolId, first!.id)).toMatchObject({ ok: false });

    /* A teacher leaves: their classes go to a colleague and nobody loses a mark. */
    ok(await endAccess(await boss(), staffOf(teacher), staffOf(outsider)));
    expect(await classFor(teacher.id, room)).toBeNull();
    expect(await classFor(outsider.id, room)).not.toBeNull();
    expect((await myClasses(childId)).flatMap((c) => c.tests).map((t) => t.title)).toEqual(["First test"]);
    const { approved } = await ownersList();
    expect(approved.find((s) => s.school.id === schoolId)).toMatchObject({ students: STUDENTS, classes: 12, staff: TEACHERS });
    expect((await signIn(teacher.email, PASSWORD)).ok).toBe(true);
    vi.useRealTimers();
    said("done");
  });
});
