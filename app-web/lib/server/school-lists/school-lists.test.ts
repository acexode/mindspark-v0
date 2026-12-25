// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { adult, makeSchool, PASSWORD, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 90_000, hookTimeout: 120_000 });

const { listAccess, studentAccess, classTeacherAccess, ownClasses } = await import("./access");
const { listOf } = await import("./list");
const { addNames } = await import("./add");
const { startSlips, makeSlips, giveNewPassword, parentCode } = await import("./slips");
const { lookAtPlace, joinSchool, toAgree, agreeToSchool, takeBackAgreement } = await import("./join");
const { moveStudent, markLeft, bringBack, takeOff, correctStudent, moveUpSheet, moveEveryoneUp } = await import("./moves");
const { subjectView, classTeacherView, classTotals } = await import("./learning");
const { whoCanSee, newsFor } = await import("./who");
const { signIn, chooseOwnPassword, accountForProfile, currentAccount } = await import("@/lib/server/auth");
const { readProfileById, updateProfileById } = await import("@/lib/server/profile/store");
const { classRepo } = await import("@/lib/server/classes/store");
const { unseenAbout } = await import("@/lib/server/schools/log");
const { adultsWeLinked, removeLinked } = await import("@/lib/server/school-lists/parents");
const { linkGuardian, guardiansOf, unlinkGuardian } = await import("@/lib/server/adults/guardians");
const { spendInvite } = await import("@/lib/server/schools/invites");
const { syncSchool } = await import("@/lib/server/schools/rooms");
const { testSubject } = await import("@/lib/server/classes/bank");
const { emptyRecord } = await import("@/lib/domain/mastery/mastery");
const { clearTestCookies } = await import("@/tests/helpers/cookie-jar");

type Made = Awaited<ReturnType<typeof makeSchool>>;
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error(`refused: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
};

describe("a school's list", () => {
  useStoreMode("db");
  let head: Person, subject: Person, tutor: Person, stranger: Person;
  let unity: Made, other: Made;

  beforeAll(async () => {
    head = await adult("Mrs Adeyemi");
    subject = await adult("Mr Sani");
    tutor = await adult("Miss Eze");
    stranger = await adult("Mr Bello");
    unity = await makeSchool("Unity College", head);
    other = await makeSchool("Crescent Academy", stranger);
    const teaches = await unity.repo.addStaff({ profileId: subject.id, name: "Mr Sani", admin: false });
    await unity.repo.setTeaching({ classId: unity.klass.id, subjectKey: "maths", staffId: teaches.id });
    const leads = await unity.repo.addStaff({ profileId: tutor.id, name: "Miss Eze", admin: false });
    await unity.repo.changeClass(unity.klass.id, { classTeacherId: leads.id });
    await syncSchool(unity.repo);
  });

  const asHead = async () => {
    await head.enter();
    return ok(await listAccess(unity.school.id));
  };
  const one = async (name: string) => (await unity.repo.students({ left: true })).find((s) => s.name === name)!;
  const added = async (name: string, admissionNo = "") => {
    const pass = await asHead();
    ok(await addNames(pass, [{ name, classId: unity.klass.id, admissionNo }]));
    return one(name);
  };
  const slipFor = async (id: string, again = false) => {
    const pass = await asHead();
    ok(await startSlips(pass, 1, true));
    const [r] = ok(await makeSlips(pass, [id], again)).results;
    return r!;
  };
  const room = async () => (await classRepo().getClass((await unity.repo.teaching({ classId: unity.klass.id })).find((t) => t.subjectKey === "maths")!.roomId!))!;

  it("lets in an administrator to every class, a class teacher to their own, and nobody else", async () => {
    const second = await unity.repo.addClass({ level: "SS1", arm: "" });
    if (second === "taken") throw new Error("taken");
    expect((await asHead()).classes).toHaveLength(2);
    await tutor.enter();
    expect(ok(await listAccess(unity.school.id)).classes.map((c) => c.id)).toEqual([unity.klass.id]);
    expect(await listAccess(unity.school.id, second.id)).toMatchObject({ ok: false, reason: "not-found" });
    expect((await ownClasses(tutor.id)).map((c) => c.name)).toEqual(["SS2 Gold"]);
    expect(await classTeacherAccess(unity.klass.id)).toMatchObject({ ok: true });
    expect(await classTeacherAccess(other.klass.id)).toMatchObject({ ok: false, reason: "not-found" });
    expect(await studentAccess(unity.school.id, unity.listed.id)).toMatchObject({ ok: true });
    for (const who of [subject, stranger]) {
      await who.enter();
      expect(await listAccess(unity.school.id)).toMatchObject({ ok: false, reason: "not-found" });
      expect(await studentAccess(unity.school.id, unity.listed.id)).toMatchObject({ ok: false });
      expect(await classTeacherAccess(unity.klass.id)).toMatchObject({ ok: false, reason: "not-found" });
    }
    // Another school's student is nobody, even through a school that is yours.
    await head.enter();
    expect(await studentAccess(unity.school.id, other.listed.id)).toMatchObject({ ok: false, reason: "not-found" });
  });

  it("adds all or nobody", async () => {
    const pass = await asHead();
    const count = (await unity.repo.students()).length;
    const n = (name: string, admissionNo = "", classId = unity.klass.id) => ({ name, admissionNo, classId });
    for (const bad of [[n("Tobi Ade"), n("Sade Ojo", "001")], [n("Tobi Ade", "9"), n("Sade Ojo", "9")], [n("Tobi Ade"), n("call 08031234567")], [n("Tobi Ade", "", other.klass.id)], []]) expect((await addNames(pass, bad)).ok).toBe(false);
    expect((await unity.repo.students()).length).toBe(count);
    ok(await addNames(pass, [n("TOBI ADE"), n("Sade Ojo", "S/2")]));
    expect((await listOf(pass)).filter((s) => ["Tobi Ade", "Sade Ojo"].includes(s.name)).map((s) => [s.className, s.state, s.agreed])).toEqual([["SS2 Gold", "none", false], ["SS2 Gold", "none", false]]);
  });

  it("makes a log-in once, says it once, and it works", async () => {
    const pass = await asHead();
    const tobi = await one("Tobi Ade");
    expect(await makeSlips(pass, [tobi.id], false)).toMatchObject({ ok: false }); // nobody has said parents know
    expect(await startSlips(pass, 1, false)).toMatchObject({ ok: false });
    ok(await startSlips(pass, 1, true));

    // Two windows at once: one account.
    const both = (await Promise.all([makeSlips(pass, [tobi.id], false), makeSlips(pass, [tobi.id], false)])).flatMap((r) => ok(r).results);
    const good = both.flatMap((r) => (r.ok ? [r.slip] : []));
    expect(good).toHaveLength(1);
    const slip = good[0]!;
    expect(slip).toMatchObject({ className: "SS2 Gold", username: "tobi.ade" });
    const id = (await one("Tobi Ade")).profileId!;
    expect(await readProfileById(id)).toMatchObject({ preferredName: "Tobi Ade", classLevel: "SS2", educationLevel: "secondary", selectedSubjectIds: ["sec.mathematics"], onboarded: true });
    expect(JSON.stringify(await unity.repo.log())).not.toContain(slip.password);

    // Run again without asking for new ones: left alone, so the printed slip still works.
    expect((await slipFor(tobi.id)).ok).toBe(false);
    clearTestCookies();
    expect(await signIn(slip.username, slip.password)).toMatchObject({ ok: true, profileId: id });
    expect((await currentAccount())?.temporaryPassword).toBe(true);
    expect((await listOf(await asHead())).find((s) => s.id === tobi.id)).toMatchObject({ state: "waiting", username: "tobi.ade" });

    // Lost before it was used: a new slip, and the old password and codes stop working.
    const again = await slipFor(tobi.id, true);
    if (!again.ok) throw new Error(again.why);
    expect(again.slip.username).toBe(slip.username);
    expect((await signIn(slip.username, slip.password)).ok).toBe(false);
    expect(await spendInvite("student", slip.linkCode)).toBeNull();
    expect(await spendInvite("guardian", slip.parentCode)).toBeNull();
    expect(await signIn(slip.username, again.slip.password)).toMatchObject({ ok: true });
    await chooseOwnPassword("my very own words");
  });

  it("gives a name with a claimed place and no account one, under the same id", async () => {
    const ife = await added("Ife Ojo");
    expect(await unity.repo.claimStudent(ife.id, "half-made")).toBe(true);
    expect((await slipFor(ife.id)).ok).toBe(true);
    expect((await one("Ife Ojo")).profileId).toBe("half-made");
    expect(await accountForProfile("half-made")).toMatchObject({ signInName: "ife.ojo" });
  });

  it("a forgotten password: only for accounts the school made, told to the student, signed out everywhere", async () => {
    const tobi = await one("Tobi Ade");
    expect((await slipFor(tobi.id, true)).ok).toBe(false); // in use: a slip is not the way
    await tutor.enter();
    const reset = ok(await giveNewPassword(ok(await studentAccess(unity.school.id, tobi.id)), tobi));
    expect((await signIn("tobi.ade", "my very own words")).ok).toBe(false);
    expect(await newsFor(tobi.profileId!)).toMatchObject([{ by: "Miss Eze", isNew: true, said: expect.stringContaining("one-time password") }]);
    expect((await unity.repo.log())[0]).toMatchObject({ action: "password-reset", aboutId: tobi.profileId, actorName: "Miss Eze" });
    clearTestCookies();
    expect((await signIn("tobi.ade", reset.password)).ok).toBe(true);
    await chooseOwnPassword("my other own words");
  });

  it("shows nothing of a student's until they agree, and stops when they take it back", async () => {
    const tobi = await one("Tobi Ade");
    const id = tobi.profileId!;
    const testRoom = await room();
    const inRoom = async () => (await classRepo().membersOf([testRoom.id])).some((m) => m.profileId === id);
    expect(await toAgree(id)).toMatchObject([{ school: "Unity College", className: "SS2 Gold", listedAs: "Tobi Ade" }]);
    await subject.enter();
    expect(await subjectView(testRoom)).toMatchObject({ sharing: 0, students: [] });
    expect(await inRoom()).toBe(false);

    ok(await agreeToSchool(id, unity.school.id, "Tobi"));
    expect((await readProfileById(id))?.preferredName).toBe("Tobi");
    expect(await toAgree(id)).toEqual([]);
    expect(await inRoom()).toBe(true);
    expect((await subjectView(testRoom))?.students.map((s) => s.name)).toEqual(["Tobi Ade"]);

    ok(await takeBackAgreement(id, unity.school.id));
    expect(await subjectView(testRoom)).toMatchObject({ sharing: 0, students: [] });
    expect(await inRoom()).toBe(false);
    ok(await agreeToSchool(id, unity.school.id, "Tobi"));
    expect((await agreeToSchool(id, other.school.id, "Tobi")).ok).toBe(false);
  });

  it("each member of staff gets what the table in the plan says", async () => {
    const own = testSubject("sec.mathematics", "SS2")!.subject.topics[0]!;
    const ids = own.subtopics.map((s) => s.id);
    for (const [name, score] of [["Amina Yusuf", 20], ["Chidi Okafor", 50], ["Efe Oghene", 90]] as const) {
      const row = await added(name);
      ok(await slipFor(row.id) as { ok: true });
      const id = (await one(name)).profileId!;
      await updateProfileById(id, (p) => ({
        ...p,
        mastery: Object.fromEntries(ids.map((s) => [s, { ...emptyRecord(s), score, evidenceCount: 9 }])),
        misconceptions: { "sec.mathematics.mc.percentage-of-wrong-base": { status: "confirmed", hits: [], since: "2026-12-01", reason: "x" } } as never,
      }));
      ok(await agreeToSchool(id, unity.school.id, name));
    }
    const testRoom = await room();
    await subject.enter();
    const seen = (await subjectView(testRoom))!;
    const topic = seen.topics.find((t) => t.id === own.id)!;
    expect(topic).toMatchObject({ counted: 3, knows: 1, gettingThere: 1, behind: 1, behindNames: ["Amina Yusuf"] });
    expect(seen.students.find((s) => s.name === "Amina Yusuf")!.needs).toEqual([own.name]);
    // Patterns are numbers: no name of a student is anywhere in them.
    expect(seen.patterns).toHaveLength(1);
    expect(seen.patterns!.every((p) => Object.keys(p).sort().join() === "name,students" && p.students >= 3)).toBe(true);
    expect(JSON.stringify(seen)).not.toMatch(/profileId|tutor|homework|email/i);

    await tutor.enter();
    const pass = ok(await classTeacherAccess(unity.klass.id));
    expect(await subjectView(testRoom)).toBeNull(); // a class teacher has the class by subject, not each student's topics
    const theirs = (await classTeacherView(pass, pass.klass))!;
    expect(theirs.subjects.find((s) => s.key === "maths")!.topics.find((t) => t.id === own.id)).toEqual({ id: own.id, name: own.name, counted: 3, score: topic.score, knows: 1, gettingThere: 1, behind: 1 });
    expect(theirs.readiness?.map((r) => r.name)).toContain("Amina Yusuf");
    expect(JSON.stringify(theirs)).not.toMatch(/patterns|behindNames|profileId/);
    expect(await classTotals(pass, pass.klass)).toBeNull();

    const boss = await asHead();
    const totals = (await classTotals(boss, unity.klass))!;
    expect(JSON.stringify(totals)).not.toMatch(/Amina|Chidi|Efe|Tobi|profileId/);
    expect(await classTeacherView(boss, unity.klass)).toBeNull();
    expect(await subjectView(testRoom)).toBeNull(); // the head no longer teaches it

    // A teacher who leaves the school loses it at once.
    const sani = (await unity.repo.staff()).find((s) => s.profileId === subject.id)!;
    await unity.repo.changeStaff(sani.id, { leftAt: new Date().toISOString() });
    await subject.enter();
    expect(await subjectView(testRoom)).toBeNull();
    await unity.repo.changeStaff(sani.id, { leftAt: null });
    expect(await subjectView(testRoom)).not.toBeNull();
  });

  it("a student joins with their own account: nothing lost, the unused one cleared, a parent carried over", async () => {
    const own = await student("Zainab Musa");
    await updateProfileById(own.id, (p) => ({ ...p, xp: 420 }));
    const listed = await added("Musa Zainab");
    const made = await slipFor(listed.id);
    if (!made.ok) throw new Error(made.why);
    const unused = (await one("Musa Zainab")).profileId!;
    const parent = await adult("Mr Musa");
    await linkGuardian({ adultId: parent.id, childId: unused, via: "school", shares: null, consent: null });

    const profile = (await readProfileById(own.id))!;
    expect(ok(await lookAtPlace(own.id, profile, made.slip.linkCode)).place).toEqual({ school: "Unity College", className: "SS2 Gold", listedAs: "Musa Zainab", leaving: null });
    expect((await lookAtPlace(own.id, { ...profile, educationLevel: "undergraduate" }, made.slip.linkCode)).ok).toBe(false);
    ok(await joinSchool(own.id, profile, made.slip.linkCode));

    expect(await one("Musa Zainab")).toMatchObject({ profileId: own.id, madeBySchool: false, agreedAt: expect.any(String) });
    expect((await readProfileById(own.id))?.xp).toBe(420);
    expect([await accountForProfile(unused), await readProfileById(unused)]).toEqual([null, null]);
    expect((await guardiansOf(own.id)).map((g) => g.adultId)).toEqual([parent.id]);
    expect(await spendInvite("guardian", made.slip.parentCode)).toMatchObject({ childId: own.id });
    expect((await joinSchool(own.id, profile, made.slip.linkCode)).ok).toBe(false); // used
    // Theirs, so the school can't touch the password.
    const pass = await asHead();
    expect((await giveNewPassword(pass, await one("Musa Zainab"))).ok).toBe(false);
    expect((await signIn(own.email, PASSWORD)).ok).toBe(true);
    expect((await listOf(await asHead())).find((s) => s.id === listed.id)).toMatchObject({ state: "own", username: null, agreed: true });
  });

  it("a school can take off an adult its own code linked, and sees nothing of the family's own links", async () => {
    const musa = await one("Musa Zainab");
    const [byCode] = await guardiansOf(musa.profileId!);
    const byChild = await adult("Mrs Musa");
    await linkGuardian({ adultId: byChild.id, childId: musa.profileId!, via: "child", shares: null, consent: null });
    const pass = await asHead();
    expect((await adultsWeLinked(musa)).map((a) => a.id)).toEqual([byCode!.adultId]);
    expect((await removeLinked(pass, musa, byChild.id)).ok).toBe(false);
    ok(await removeLinked(pass, musa, byCode!.adultId));
    expect((await guardiansOf(musa.profileId!)).map((g) => g.adultId)).toEqual([byChild.id]);
    expect((await unseenAbout(musa.profileId!)).some((e) => e.action === "guardian-removed" && e.actorId === pass.adult.id)).toBe(true);
    await unlinkGuardian(byChild.id, musa.profileId!);
  });

  it("joining another school leaves the first, which is not told where", async () => {
    const own = (await one("Musa Zainab")).profileId!;
    await stranger.enter();
    const pass = ok(await listAccess(other.school.id));
    ok(await startSlips(pass, 1, true));
    const [made] = ok(await makeSlips(pass, [other.listed.id], false)).results;
    if (!made!.ok) throw new Error(made!.why);
    const profile = (await readProfileById(own))!;
    expect(ok(await lookAtPlace(own, profile, made!.slip.linkCode)).place.leaving).toBe("Unity College");
    ok(await joinSchool(own, profile, made!.slip.linkCode));
    expect(await one("Musa Zainab")).toMatchObject({ profileId: null, leftAt: expect.any(String), classId: null });
    expect((await classRepo().membersOf([(await room()).id])).some((m) => m.profileId === own)).toBe(false);
    expect(JSON.stringify(await unity.repo.log())).not.toContain("Crescent");
    expect((await whoCanSee(own)).schools.map((s) => s.name)).toEqual(["Crescent Academy"]);
  });

  it("tells the student who sees what", async () => {
    const id = (await one("Amina Yusuf")).profileId!;
    const [school] = (await whoCanSee(id)).schools;
    expect(school).toMatchObject({ name: "Unity College", className: "SS2 Gold", madeBySchool: true, agreedOn: expect.any(String) });
    expect(school!.staff).toEqual([
      { name: "Miss Eze", jobs: ["class-teacher"], subjects: [] },
      { name: "Mr Sani", jobs: ["teacher"], subjects: ["Mathematics"] },
      { name: "Mrs Adeyemi", jobs: ["teacher", "admin"], subjects: ["Yoruba"] },
    ]);
  });

  it("corrects, moves, lets go and brings back", async () => {
    const pass = await asHead();
    const ss1 = (await unity.repo.classes()).find((c) => c.level === "SS1")!;
    const amina = await one("Amina Yusuf");
    expect((await correctStudent(pass, amina, "Amina Yusuf", "001")).ok).toBe(false);
    ok(await correctStudent(pass, amina, "Amina B. Yusuf", "77"));
    expect((await classRepo().membersOf([(await room()).id])).map((m) => m.name)).toContain("Amina B. Yusuf");
    ok(await moveStudent(pass, await one("Amina B. Yusuf"), ss1.id));
    expect((await readProfileById(amina.profileId!))?.classLevel).toBe("SS1");
    expect((await newsFor(amina.profileId!))[0]).toMatchObject({ said: "You were moved from SS2 Gold to SS1.", by: "Mrs Adeyemi" });
    expect(await moveStudent(pass, await one("Amina B. Yusuf"), other.klass.id)).toMatchObject({ ok: false });

    ok(await markLeft(pass, await one("Amina B. Yusuf")));
    const gone = await one("Amina B. Yusuf");
    expect(gone).toMatchObject({ classId: null, agreedAt: null, profileId: amina.profileId });
    expect((await giveNewPassword(pass, gone)).ok).toBe(false);
    expect((await parentCode(pass, gone)).ok).toBe(false);
    expect((await whoCanSee(amina.profileId!)).schools).toEqual([]);
    expect(await accountForProfile(amina.profileId!)).not.toBeNull();
    await tutor.enter();
    expect(await studentAccess(unity.school.id, gone.id)).toMatchObject({ ok: false });

    ok(await bringBack(pass, gone, unity.klass.id));
    expect(await one("Amina B. Yusuf")).toMatchObject({ madeBySchool: true, agreedAt: null, classId: unity.klass.id });
    await unity.repo.changeStudents([gone.id], { classId: null, leftAt: new Date(Date.now() - 40 * 86_400_000).toISOString(), agreedAt: null });
    ok(await bringBack(pass, await one("Amina B. Yusuf"), unity.klass.id));
    expect((await one("Amina B. Yusuf")).madeBySchool).toBe(false); // theirs alone for too long

    const sade = await one("Sade Ojo");
    ok(await takeOff(pass, sade));
    expect(await unity.repo.studentById(sade.id)).toBeNull();
    expect((await takeOff(pass, await one("Tobi Ade"))).ok).toBe(false);
  });

  it("moves everyone up in one go, or not at all", async () => {
    const pass = await asHead();
    const sheet = await moveUpSheet(pass);
    const ss2 = sheet.classes.find((c) => c.id === unity.klass.id)!;
    const [stays, goes] = [ss2.students.find((s) => s.name === "Chidi Okafor")!, ss2.students.find((s) => s.name === "Ife Ojo")!];
    const plan = [{ from: ss2.id, to: { kind: "make" } as const, repeat: [stays.id], leave: [goes.id] }];
    expect((await moveEveryoneUp(pass, plan, "an old page")).ok).toBe(false);
    expect((await moveUpSheet(pass)).seen).toBe(sheet.seen);
    expect(ok(await moveEveryoneUp(pass, plan, sheet.seen))).toMatchObject({ moved: ss2.students.length - 2, left: 1 });
    const after = await unity.repo.students({ left: true });
    const ss3 = (await unity.repo.classes()).find((c) => c.level === "SS3")!;
    expect(ss3.arm).toBe("Gold");
    expect(after.filter((s) => s.classId === unity.klass.id).map((s) => s.name)).toEqual(["Chidi Okafor"]);
    expect(after.find((s) => s.name === "Ife Ojo")?.leftAt).not.toBeNull();
    const tobi = after.find((s) => s.name === "Tobi Ade")!;
    expect(tobi).toMatchObject({ classId: ss3.id, agreedAt: expect.any(String) });
    expect((await readProfileById(tobi.profileId!))?.classLevel).toBe("SS3");
    expect((await moveEveryoneUp(pass, plan, sheet.seen)).ok).toBe(false); // pressed twice
  });
});
