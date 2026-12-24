// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTestCookies, testCookies, testRequest } from "@/tests/helpers/cookie-jar";
import { STORE_MODES, useStoreMode } from "@/tests/helpers/store-modes";

/**
 * Classes through the real server actions, in both store modes: who may do what, one attempt each, the server's clock,
 * and above all that nothing a student's browser is sent before a test closes says which answers are right.
 */
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
class Redirect extends Error {
  constructor(readonly url: string) {
    super(`redirect to ${url}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Redirect(url);
  },
}));

const { signUp, logIn } = await import("@/features/auth/server/actions");
const teach = await import("@/features/classes/server/teacher-actions");
const learn = await import("@/features/classes/server/student-actions");
const { currentAccount, currentProfileId, ensureProfileId, signUp: openAccount } = await import("@/lib/server/auth");
const { validateTeacherSignUp } = await import("@/lib/domain/auth/validation");
const { getPrivacyNotice } = await import("@/lib/content/legal");
const { readProfileById, updateProfile, updateProfileById } = await import("@/lib/server/profile/store");
const { readEvidence } = await import("@/lib/server/evidence/store");
const { deleteEverything } = await import("@/lib/server/erasure");
const { classRepo } = await import("@/lib/server/classes/store");
const { withoutRunningTest } = await import("@/lib/server/classes/held-back");
const { countClosedTests } = await import("@/lib/server/classes/settle");
const { classOverview, testProgress, testResults } = await import("@/lib/server/classes/results");
const { myClasses, runningPaper, testPage } = await import("@/lib/server/classes/sitting");
const { getQuestionById } = await import("@/lib/content/loader");
const { collectExport } = await import("@/lib/server/portable/transfer");
const { previewImport } = await import("@/lib/server/portable/service");

const MATHS = "sec.mathematics";
const PASSWORD = "harmattan mornings";
const T0 = Date.parse("2026-12-22T08:00:00.000Z");
const MIN = 60_000;
const suffix = () => Math.random().toString(36).slice(2, 7);
let ip = 0;
vi.setConfig({ testTimeout: 90_000 });

function at(minutes: number): void {
  vi.setSystemTime(T0 + minutes * MIN);
}

type Browser = Array<{ name: string; value: string }>;
/** Runs `fn` in one person's browser; their cookies come out and go back in. */
async function as<T>(who: Browser, fn: () => Promise<T>): Promise<T> {
  clearTestCookies();
  for (const { name, value } of who) testCookies.set(name, value);
  try {
    return await fn();
  } finally {
    who.splice(0, who.length, ...testCookies.getAll());
  }
}
const form = (fields: Record<string, string | string[]>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) for (const v of [value].flat()) data.append(key, v);
  return data;
};
async function went(run: Promise<unknown>): Promise<string> {
  try {
    return `stayed: ${JSON.stringify(await run)}`;
  } catch (error) {
    if (error instanceof Redirect) return error.url;
    throw error;
  }
}

/** One who signed up before schools did: they keep their account and classes, but nobody can become one now. */
async function newTeacher(name = "Mrs Adeyemi"): Promise<{ who: Browser; id: string }> {
  const who: Browser = [];
  testRequest.headers.set("x-forwarded-for", `198.51.100.${++ip}`);
  return as(who, async () => {
    const [id, at] = [crypto.randomUUID(), new Date().toISOString()];
    await classRepo().putTeacher({ id, name, school: "Unity College, Kano", country: "NG", consent: { at, noticeVersion: getPrivacyNotice().version }, createdAt: at });
    expect((await openAccount({ kind: "username", identifier: `t.${suffix()}`, name, password: PASSWORD, profileId: id, role: "teacher" })).ok).toBe(true);
    return { who, id: (await currentAccount())!.profileId };
  });
}
async function newStudent(name: string): Promise<{ who: Browser; id: string; username: string }> {
  const who: Browser = [];
  const username = `s.${suffix()}`;
  testRequest.headers.set("x-forwarded-for", `198.51.100.${++ip}`);
  return as(who, async () => {
    expect(await went(signUp({}, form({ level: "secondary", name, username, password: PASSWORD, terms: "on", guardian: "on" })))).toBe("/onboarding");
    const id = (await currentAccount())!.profileId;
    await updateProfileById(id, (p) => ({ ...p, onboarded: true, classLevel: "SS2" }));
    return { who, id, username };
  });
}
async function newClass(teacher: Browser): Promise<{ id: string; code: string }> {
  const url = await as(teacher, () => went(teach.createClass({}, form({ name: "SS2 Gold", classLevel: "SS2", subject: MATHS }))));
  const id = url.split("/").at(-1)!;
  return { id, code: (await classRepo().getClass(id))!.code };
}
const joining = (code: string, name: string) => form({ code, name, agree: "on" });
const TOPICS = ["sec.mathematics.algebra.linear-equations", "sec.mathematics.algebra.quadratic-equations"];

/** A test of ten questions, open from minute 0 to minute 60, twenty minutes each. */
async function openTest(teacher: Browser, classId: string): Promise<string> {
  return as(teacher, async () => {
    const url = await went(teach.createTest(classId, {}, form({ title: "Equations", subject: MATHS, subtopic: TOPICS, count: "10" })));
    expect(url).toMatch(/^\/teach\/classes\/.+\/tests\/.+$/);
    const id = url.split("/").at(-1)!;
    expect(await teach.setTest(id, { minutes: 20, opensAt: null, closesAt: "2026-12-22T10:00" })).toEqual({ ok: true });
    return id;
  });
}

/** What a student would send to answer `right` questions right and the rest wrong. */
async function answersFor(profileId: string, testId: string, right: number): Promise<Record<string, string>> {
  const attempt = (await classRepo().getAttempt(testId, profileId))!;
  return Object.fromEntries(
    attempt.paper.map((item, i) => {
      const key = item.options.indexOf(getQuestionById(item.questionId)!.correctOptionId!);
      return [`q${i + 1}`, "abcd"[i < right ? key : (key + 1) % 4]!];
    }),
  );
}

describe.each(STORE_MODES)("classes (%s)", (mode) => {
  useStoreMode(mode);

  it("no longer lets a teacher sign themselves up", async () => {
    const who: Browser = [];
    await as(who, async () => {
      const fields = { level: "teacher", name: "Mrs Adeyemi", username: `t.${suffix()}`, identifier: `t.${suffix()}`, email: "", password: PASSWORD, terms: "on" };
      expect(await went(signUp({}, form(fields)))).toContain("Teachers join with an invitation from their school.");
      expect(await currentAccount()).toBeNull();
    });
  });
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    at(0);
  });
  afterEach(() => vi.useRealTimers());

  it("lets a teacher who signed up before in, with no student profile and no way to make one", async () => {
    const { who } = await newTeacher("Mr Bello");
    const identifier = await as(who, async () => (await currentAccount())!.signInName);
    await as(who, async () => {
      expect(await currentAccount()).toMatchObject({ role: "teacher", name: "Mr Bello" });
      expect(await currentProfileId()).toBeNull();
      await expect(ensureProfileId()).rejects.toThrow("no student profile");
      await expect(updateProfile((p) => p)).rejects.toThrow("no student profile");
      expect(await readProfileById((await currentAccount())!.profileId)).toBeNull();
      expect(await previewImport(new Uint8Array([1, 2, 3]), undefined)).toMatchObject({ ok: false, status: 403 });
    });
    await as([], async () => expect(await went(logIn({}, form({ method: "username", identifier, password: PASSWORD })))).toBe("/teach"));
    // The words an adult's sign-up is checked against now live with the school's and the staff invitation's.
    expect(Object.keys(validateTeacherSignUp({ name: "call 08031234567", identifier: "x", password: "short", school: "see www.a.ng", terms: false })).sort()).toEqual(["identifier", "name", "password", "school", "terms"]);
  });

  it("refuses students, guests and other teachers everywhere", async () => {
    const teacher = await newTeacher();
    const other = await newTeacher("Mr Okafor");
    const student = await newStudent("Ada");
    const room = await newClass(teacher.who);
    const testId = await openTest(teacher.who, room.id);
    const member = { id: "m1", classId: room.id, profileId: student.id, name: "Ada", joinedAt: new Date().toISOString() };
    await classRepo().addMember({ ...member, id: crypto.randomUUID() }, 10);
    const memberId = (await classRepo().membersOf([room.id]))[0]!.id;
    const question = (await classRepo().getTest(testId))!.questionIds[0]!;
    const before = JSON.stringify([await classRepo().getClass(room.id), await classRepo().getTest(testId)]);

    for (const who of [student.who, other.who, []]) {
      await as(who, async () => {
        for (const result of [
          await teach.renameClass(room.id, "Mine now"),
          await teach.renewCode(room.id),
          await teach.setJoining(room.id, false),
          await teach.removeMember(room.id, memberId),
          await teach.deleteClass(room.id),
          await teach.swapQuestion(testId, question),
          await teach.setTest(testId, { minutes: 20, opensAt: null, closesAt: "2026-12-22T12:00" }),
          await teach.unsetTest(testId),
          await teach.closeTestNow(testId),
          await teach.addTestTime(testId, { to: "everyone", minutes: 15, seen: { times: 0, answersOut: false } }),
          await teach.addTestTime(testId, { to: [memberId], minutes: 15, seen: { times: 0, answersOut: true } }),
          await teach.deleteTest(testId),
        ]) expect(result).toMatchObject({ ok: false });
        expect(await teach.memberCount(room.id)).toBeNull();
        expect(await teach.liveProgress(testId)).toBeNull();
        expect(await teach.createTest(room.id, {}, form({ title: "Mine", subject: MATHS, subtopic: TOPICS, count: "10" }))).toHaveProperty("error");
      });
    }
    for (const who of [student.who, []]) await as(who, async () => {
      expect(await teach.createClass({}, form({ name: "Mine", classLevel: "SS2", subject: MATHS }))).toHaveProperty("error");
    });
    expect(JSON.stringify([await classRepo().getClass(room.id), await classRepo().getTest(testId)])).toBe(before);
    expect(await classRepo().membersOf([room.id])).toHaveLength(1);

    // And the other way round: a teacher or a guest cannot act as a student.
    for (const who of [teacher.who, []]) await as(who, async () => {
      expect(await learn.joinClass({}, joining(room.code, "Me"))).toHaveProperty("error");
      expect(await learn.startTest(testId)).toMatchObject({ ok: false });
      expect(await learn.saveTest(testId, {}, [])).toMatchObject({ ok: false });
      expect(await learn.handInTest(testId, {}, [])).toMatchObject({ ok: false });
      expect(await learn.myTestTime(testId)).toEqual({ clock: null, canStart: false });
      expect(await learn.testTimeUp(testId, {}, [])).toEqual({ more: null });
    });
  });

  it("joins by code only with agreement, honours a closed door and a new code, and slows down guessing", async () => {
    const teacher = await newTeacher();
    const student = await newStudent("Ada");
    const room = await newClass(teacher.who);
    await as(student.who, async () => {
      expect(await learn.joinClass({}, form({ code: room.code, name: "Ada O." }))).toMatchObject({ error: expect.stringContaining("agree") });
      expect(await learn.joinClass({}, joining(room.code, "Ada 08031234567"))).toMatchObject({ error: expect.stringContaining("phone number") });
      expect(await went(learn.findClass({}, form({ code: `${room.code.slice(0, 3)} ${room.code.slice(3).toLowerCase()}` })))).toBe(`/classes/join?code=${room.code}`);
    });
    await as(teacher.who, async () => expect(await teach.setJoining(room.id, false)).toEqual({ ok: true }));
    await as(student.who, async () => expect(await learn.joinClass({}, joining(room.code, "Ada O."))).toMatchObject({ error: expect.stringContaining("isn't taking") }));
    await as(teacher.who, async () => {
      expect(await teach.setJoining(room.id, true)).toEqual({ ok: true });
      expect(await teach.renewCode(room.id)).toEqual({ ok: true });
    });
    const fresh = (await classRepo().getClass(room.id))!.code;
    expect(fresh).not.toBe(room.code);
    await as(student.who, async () => {
      expect(await learn.joinClass({}, joining(room.code, "Ada O."))).toMatchObject({ error: expect.stringContaining("No class has that code") });
      expect(await went(learn.joinClass({}, joining(fresh, "Ada O.")))).toBe(`/classes/${room.id}?joined=1`);
      expect(await went(learn.joinClass({}, joining(fresh, "Ada O.")))).toBe(`/classes/${room.id}?joined=1`);
    });
    expect(await classRepo().membersOf([room.id])).toHaveLength(1);
    // What the student's pages hold: the teacher's name and school, never the code or anyone else.
    const mine = JSON.stringify(await myClasses(student.id));
    expect(mine).toContain("Mrs Adeyemi");
    expect(mine).toContain("Unity College, Kano");
    expect(mine).not.toContain(fresh);
    expect(mine).not.toContain(teacher.id);

    await as(student.who, async () => {
      let slowed = "";
      for (let i = 0; i < 12; i += 1) slowed = ((await learn.joinClass({}, joining("CCCCCC", "Ada"))) as { error?: string }).error ?? "";
      expect(slowed).toContain("Wait a minute");
    });
  });

  it("runs a test from draft to results, giving nothing away until it closes", async () => {
    const teacher = await newTeacher();
    const [ada, bola, chidi, dayo] = [await newStudent("Ada"), await newStudent("Bola"), await newStudent("Chidi"), await newStudent("Dayo")];
    const room = await newClass(teacher.who);
    for (const [s, name] of [[ada, "Ada O."], [bola, "Bola A."], [chidi, "Chidi E."], [dayo, "Dayo M."]] as const) await as(s.who, () => went(learn.joinClass({}, joining(room.code, name))));

    // A draft is the teacher's alone; one question is swapped.
    const testId = await as(teacher.who, async () => (await went(teach.createTest(room.id, {}, form({ title: "Equations", subject: MATHS, subtopic: TOPICS, count: "10" })))).split("/").at(-1)!);
    const first = (await classRepo().getTest(testId))!.questionIds;
    expect(await testPage(ada.id, testId)).toBeNull();
    await as(ada.who, async () => expect(await learn.startTest(testId)).toMatchObject({ ok: false }));
    await as(teacher.who, async () => {
      expect(await teach.swapQuestion(testId, first[0]!)).toEqual({ ok: true });
      expect(await teach.swapQuestion(testId, first[0]!)).toMatchObject({ ok: false });
      // Set for 09:30 Nigerian time (minute 30), closing at 10:30; taken back; set again.
      expect(await teach.setTest(testId, { minutes: 20, opensAt: "2026-12-22T09:30", closesAt: "2026-12-22T09:40" })).toMatchObject({ ok: false });
      expect(await teach.setTest(testId, { minutes: 20, opensAt: "2026-12-22T09:30", closesAt: "2026-12-22T10:30" })).toEqual({ ok: true });
      expect(await teach.swapQuestion(testId, first[1]!)).toMatchObject({ ok: false });
      expect(await teach.unsetTest(testId)).toEqual({ ok: true });
      expect(await teach.setTest(testId, { minutes: 20, opensAt: "2026-12-22T09:30", closesAt: "2026-12-22T10:30" })).toEqual({ ok: true });
    });
    const test = (await classRepo().getTest(testId))!;
    expect(test.questionIds).toHaveLength(10);
    expect(test.questionIds).not.toContain(first[0]);

    await as(ada.who, async () => expect(await learn.startTest(testId)).toMatchObject({ message: expect.stringContaining("hasn't opened") }));
    at(30);
    for (const s of [ada, bola, chidi]) await as(s.who, async () => {
      expect(await went(learn.startTest(testId))).toBe(`/classes/tests/${testId}/sit`);
      expect(await went(learn.startTest(testId))).toBe(`/classes/tests/${testId}/sit`); // still the one attempt
    });
    await as(teacher.who, async () => expect(await teach.unsetTest(testId)).toMatchObject({ ok: false }));

    // Everything Ada's browser gets while the test is open.
    const paper = (await runningPaper(ada.id, testId))!;
    expect(paper.questions).toHaveLength(10);
    for (const q of paper.questions) expect(Object.keys(q).filter((k) => q[k as keyof typeof q] !== undefined).every((k) => ["id", "stem", "options", "media"].includes(k))).toBe(true);
    const others = (await runningPaper(bola.id, testId))!;
    expect(others.questions.map((q) => q.stem)).not.toEqual(paper.questions.map((q) => q.stem));
    expect(others.questions.map((q) => q.stem).sort()).toEqual(paper.questions.map((q) => q.stem).sort());

    const before = await readProfileById(ada.id);
    const sent: unknown[] = [paper];
    await as(ada.who, async () => {
      sent.push(await learn.saveTest(testId, await answersFor(ada.id, testId, 9), ["q3"]));
      sent.push(await runningPaper(ada.id, testId));
      at(40);
      sent.push(await learn.handInTest(testId, await answersFor(ada.id, testId, 8), []));
      sent.push(await testPage(ada.id, testId), await myClasses(ada.id));
      // A second attempt, a late save and a second handing-in change nothing.
      const held = JSON.stringify(await classRepo().getAttempt(testId, ada.id));
      expect(await went(learn.startTest(testId))).toBe(`/classes/tests/${testId}/sit`);
      expect(await runningPaper(ada.id, testId)).toBeNull();
      expect(await learn.saveTest(testId, await answersFor(ada.id, testId, 10), [])).toEqual({ ok: false, ended: true });
      expect(await learn.handInTest(testId, await answersFor(ada.id, testId, 10), [])).toEqual({ ok: true });
      expect(JSON.stringify(await classRepo().getAttempt(testId, ada.id))).toBe(held);
      await countClosedTests(ada.id);
    });
    const payload = JSON.stringify(sent);
    for (const id of test.questionIds) {
      const q = getQuestionById(id)!;
      expect(payload).not.toContain(id);
      if (q.explanation.length > 20) expect(payload).not.toContain(JSON.stringify(q.explanation).slice(1, -1));
    }
    for (const word of ["correctOptionId", "explanation", "optionMisconceptions", "marks", "\"correct\"", "\"right\""]) expect(payload, word).not.toContain(word);
    expect(await readProfileById(ada.id)).toEqual(before); // no XP, mastery or notebook line to give it away

    // Bola saves but never hands in; answers sent after time and grace are ignored. Chidi writes nothing.
    await as(bola.who, async () => {
      expect(await learn.saveTest(testId, await answersFor(bola.id, testId, 3), [])).toEqual({ ok: true });
      at(51);
      expect(await learn.saveTest(testId, await answersFor(bola.id, testId, 10), [])).toEqual({ ok: false, ended: true });
      expect(await learn.handInTest(testId, await answersFor(bola.id, testId, 10), [])).toEqual({ ok: true });
    });
    await as(teacher.who, async () => {
      const live = await teach.liveProgress(testId);
      expect(live?.rows.map((r) => [r.name, r.state])).toEqual([["Ada O.", "handed-in"], ["Bola A.", "handed-in"], ["Chidi E.", "handed-in"], ["Dayo M.", "not-started"]]);
      expect(JSON.stringify(live)).not.toContain(ada.id);
    });
    // Closing time itself is still too soon: someone's last save may be on its way.
    at(90);
    expect((await testPage(ada.id, testId))?.review).toBeNull();

    at(91);
    const { analysis } = await testResults(test);
    expect(analysis.students.map((s) => [s.name, s.right])).toEqual([["Ada O.", 8], ["Bola A.", 3], ["Chidi E.", 0]]);
    expect(analysis.absent.map((a) => a.name)).toEqual(["Dayo M."]);
    expect(JSON.stringify(analysis)).not.toContain(ada.id);
    expect(JSON.stringify(analysis)).not.toContain(ada.username);

    const page = (await testPage(ada.id, testId))!;
    expect(page.card.score).toEqual({ right: 8, total: 10, percent: 80 });
    expect(page.review).toHaveLength(10);
    expect(page.review!.filter((q) => q.correct)).toHaveLength(8);
    // The student's own file has a record of it: their mark, and nobody else in the class.
    const file = JSON.stringify((await collectExport(ada.id)).classes);
    expect(file).toContain('"title":"Equations"');
    expect(file).toContain('"right":8,"total":10');
    expect(file).not.toContain("profileId");
    expect(JSON.stringify(page)).not.toMatch(/Bola|Chidi|Dayo/);

    // Counted as practice once, however often it is asked.
    await Promise.all([countClosedTests(ada.id), countClosedTests(ada.id)]);
    await countClosedTests(ada.id);
    const events = (await readEvidence(ada.id)).filter((e) => e.k === "answer");
    expect(events).toHaveLength(10);
    expect(events.every((e) => e.k === "answer" && e.src === "class-test")).toBe(true);
    const after = (await readProfileById(ada.id))!;
    expect(after.xp).toBeGreaterThan(before!.xp);
    expect(after.activity?.["2026-12-22"]).toMatchObject({ answered: 10, correct: 8 });
    expect(Object.keys(after.mistakes ?? {}).length).toBeGreaterThan(0);

    // Leaving hides Ada at once; coming back brings the same result and no new attempt.
    await as(ada.who, async () => expect(await went(learn.leaveClass(room.id))).toBe("/classes"));
    expect((await testResults(test)).analysis.students.map((s) => s.name)).toEqual(["Bola A.", "Chidi E."]);
    expect(await testPage(ada.id, testId)).toBeNull();
    await as(ada.who, () => went(learn.joinClass({}, joining(room.code, "Ada O."))));
    expect((await testResults(test)).analysis.students.map((s) => s.name)).toEqual(["Ada O.", "Bola A.", "Chidi E."]);

    // The teacher deletes the account: the class goes, what students learnt stays (Bola's is counted on the way out).
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await deleteEverything(teacher.id);
    info.mockRestore();
    expect(await classRepo().getClass(room.id)).toBeNull();
    expect(await classRepo().getTest(testId)).toBeNull();
    expect(await classRepo().attemptsBy(ada.id)).toEqual([]);
    expect(await myClasses(ada.id)).toEqual([]);
    expect((await readProfileById(ada.id))!.xp).toBe(after.xp);
    expect((await readEvidence(bola.id)).filter((e) => e.k === "answer")).toHaveLength(10);
  });

  it("closes early when the teacher says so, and drops a removed student", async () => {
    const teacher = await newTeacher();
    const [ada, bola] = [await newStudent("Ada"), await newStudent("Bola")];
    const room = await newClass(teacher.who);
    for (const [s, name] of [[ada, "Ada"], [bola, "Bola"]] as const) await as(s.who, () => went(learn.joinClass({}, joining(room.code, name))));
    const testId = await openTest(teacher.who, room.id);
    for (const s of [ada, bola]) await as(s.who, async () => {
      await went(learn.startTest(testId));
      expect(await learn.saveTest(testId, await answersFor(s.id, testId, 5), [])).toEqual({ ok: true });
    });
    const bolaMember = (await classRepo().membersOf([room.id])).find((m) => m.name === "Bola")!;
    await as(teacher.who, async () => expect(await teach.removeMember(room.id, bolaMember.id)).toEqual({ ok: true }));
    await as(bola.who, async () => expect(await learn.saveTest(testId, {}, [])).toEqual({ ok: false, ended: true }));
    at(10);
    await as(teacher.who, async () => expect(await teach.closeTestNow(testId)).toEqual({ ok: true }));
    at(11);
    await as(ada.who, async () => {
      expect(await learn.myTestTime(testId)).toEqual({ clock: null, canStart: false });
      expect(await learn.saveTest(testId, await answersFor(ada.id, testId, 10), [])).toEqual({ ok: false, ended: true });
    });
    const { analysis } = await testResults((await classRepo().getTest(testId))!);
    expect(analysis.students.map((s) => [s.name, s.right, s.minutes])).toEqual([["Ada", 5, 10]]);
  });

  /** A class of named students, each with an attempt at a test open from minute 0 to 60, with three answers right and saved. */
  async function sittingClass(...names: string[]) {
    const teacher = await newTeacher();
    const room = await newClass(teacher.who);
    const students = [];
    for (const name of names) {
      const s = await newStudent(name);
      await as(s.who, () => went(learn.joinClass({}, joining(room.code, name))));
      students.push(s);
    }
    const testId = await openTest(teacher.who, room.id);
    for (const s of students) await as(s.who, async () => {
      await went(learn.startTest(testId));
      const all = await answersFor(s.id, testId, 3);
      expect(await learn.saveTest(testId, Object.fromEntries(Object.entries(all).slice(0, 5)), [])).toEqual({ ok: true });
    });
    const members = await classRepo().membersOf([room.id]);
    const add = (to: "everyone" | string[], minutes: number, times: number, answersOut = false) =>
      as(teacher.who, () => teach.addTestTime(testId, { to: to === "everyone" ? to : to.map((n) => members.find((m) => m.name === n)!.id), minutes, seen: { times, answersOut } }));
    return { teacher, room, students, testId, add, test: async () => (await classRepo().getTest(testId))! };
  }

  it("adds time for everyone, once for two tabs at once, and no clock that hasn't heard ends an attempt", async () => {
    const { students: [ada, bola], testId, add, test } = await sittingClass("Ada", "Bola");
    at(10);
    const both = await Promise.all([add("everyone", 15, 0), add("everyone", 15, 0)]);
    expect(both.map((r) => r.ok).sort()).toEqual([false, true]);
    expect(both.find((r) => !r.ok)).toMatchObject({ stale: true, message: expect.stringContaining("already been added") });
    expect((await test()).closesAt).toBe("2026-12-22T09:15:00.000Z");
    expect((await runningPaper(ada!.id, testId))?.deadline).toBe("2026-12-22T08:35:00.000Z");

    // Ada's browser still believes in minute 20. Its answers are kept and it is told the new time.
    at(20);
    await as(ada!.who, async () => {
      expect(await learn.testTimeUp(testId, await answersFor(ada!.id, testId, 7), [])).toEqual({ more: { deadline: "2026-12-22T08:35:00.000Z", serverNow: "2026-12-22T08:20:00.000Z" } });
      expect(Object.keys((await runningPaper(ada!.id, testId))!.answers)).toHaveLength(10);
    });
    // Bola really did hand in, just before more time came: they stay handed in.
    await as(bola!.who, async () => expect(await learn.handInTest(testId, {}, [])).toEqual({ ok: true }));
    expect(await add("everyone", 10, 1)).toMatchObject({ ok: true });
    expect(await add(["Bola"], 10, 2)).toMatchObject({ ok: false });
    expect(await runningPaper(bola!.id, testId)).toBeNull();
    at(45);
    await as(ada!.who, async () => expect(await learn.testTimeUp(testId, await answersFor(ada!.id, testId, 7), [])).toEqual({ more: null }));
    at(86);
    const { analysis } = await testResults(await test());
    expect(analysis.students.map((s) => [s.name, s.right, s.minutes, s.extra])).toEqual([["Ada", 7, 45, 25], ["Bola", 0, 20, 15]]);
  });

  it("keeps a submit and an extension in order when they arrive together", async () => {
    const { students: [ada], testId, add } = await sittingClass("Ada");
    at(20);
    const [ended, added] = await Promise.all([as(ada!.who.slice(), () => import("@/lib/server/classes/sitting").then((s) => s.timeUp(ada!.id, testId, {}, []))), add("everyone", 10, 0)]);
    expect(added).toMatchObject({ ok: true });
    const attempt = (await classRepo().getAttempt(testId, ada!.id))!;
    // Whichever came first, the student was told the truth: more time, or handed in with none added.
    if (ended.more) expect(attempt).toMatchObject({ deadline: ended.more.deadline, extraMinutes: 10 });
    else expect(attempt).toMatchObject({ endedBy: "time", submittedAt: "2026-12-22T08:20:00.000Z" });
    expect(Boolean(attempt.submittedAt)).toBe(!ended.more);
  });

  it("lets a cut-off student carry on after closing, hides the answers from them again, and counts each question once", async () => {
    const { teacher, room, students: [, bola, chidi], testId, add, test } = await sittingClass("Ada", "Bola", "Chidi");
    const late = await newStudent("Dayo");
    await as(late.who, () => went(learn.joinClass({}, joining(room.code, "Dayo"))));
    await as(chidi!.who, async () => learn.handInTest(testId, await answersFor(chidi!.id, testId, 10), []));
    at(61);
    // Bola looks at their marked paper, so its five answers are counted. Then the teacher lets them back in.
    await countClosedTests(bola!.id);
    expect((await testPage(bola!.id, testId))?.review).toHaveLength(10);
    expect((await readEvidence(bola!.id)).filter((e) => e.k === "answer")).toHaveLength(5);

    const dayo = (await classRepo().membersOf([room.id])).find((m) => m.name === "Dayo")!;
    expect(await add(["Bola"], 15, 0)).toMatchObject({ ok: false, stale: true, message: expect.stringContaining("classmates can now see") });
    await as(teacher.who, async () => {
      expect((await teach.liveProgress(testId))?.rows.map((r) => [r.name, r.state, r.ranOut, r.maySeeAnswers])).toEqual([["Ada", "handed-in", true, undefined], ["Bola", "handed-in", true, true], ["Chidi", "handed-in", undefined, undefined], ["Dayo", "not-started", undefined, undefined]]);
    });
    expect(await add(["Bola", "Chidi"], 15, 0, true)).toMatchObject({ ok: true, said: expect.stringMatching(/for Bola\..*Nothing was added for Chidi/) });
    await as(teacher.who, async () => expect(await teach.addTestTime(testId, { to: [dayo.id], minutes: 30, seen: { times: 1, answersOut: true } })).toMatchObject({ ok: true }));

    // Bola's answers are where they left them, and nothing says how they did.
    const mine = await testPage(bola!.id, testId);
    expect(mine).toMatchObject({ review: null, card: { state: "open", mine: "working", score: null, moreTimeUntil: "2026-12-22T09:16:00.000Z" } });
    expect(await runningPaper(bola!.id, testId)).toMatchObject({ resumed: true, deadline: "2026-12-22T09:16:00.000Z" });
    expect(Object.keys((await runningPaper(bola!.id, testId))!.answers)).toHaveLength(5);
    await countClosedTests(bola!.id);
    expect((await readEvidence(bola!.id)).filter((e) => e.k === "answer")).toHaveLength(5);
    // Nor does the mistakes notebook, which had the wrong ones from the first count.
    await as(bola!.who, async () => {
      const profile = (await readProfileById(bola!.id))!;
      expect(profile.mistakes!.items.length).toBeGreaterThan(0);
      expect((await withoutRunningTest(profile)).mistakes!.items).toEqual([]);
    });
    // Everyone else keeps their results, and the figures leave Bola and Dayo out: not absent, not a low mark.
    expect((await testPage(chidi!.id, testId))?.card.score).toMatchObject({ percent: 100 });
    let { analysis } = await testResults(await test());
    expect(analysis.students.map((s) => s.name)).toEqual(["Ada", "Chidi"]);
    expect(analysis.working.map((s) => [s.name, s.until])).toEqual([["Bola", "2026-12-22T09:16:00.000Z"], ["Dayo", "2026-12-22T09:31:00.000Z"]]);
    expect(analysis).toMatchObject({ absent: [], average: 65 });
    const rows = (await classOverview(room as never)).rows;
    expect(rows.map((r) => [r.name, r.cells[0], r.note])).toEqual([["Ada", 30, null], ["Bola", "working", null], ["Chidi", 100, null], ["Dayo", "working", null]]);

    await as(late.who, async () => expect(await went(learn.startTest(testId))).toBe(`/classes/tests/${testId}/sit`));
    expect((await runningPaper(late.id, testId))?.deadline).toBe("2026-12-22T09:21:00.000Z"); // the usual twenty minutes

    at(70);
    await as(bola!.who, async () => {
      expect(await learn.handInTest(testId, await answersFor(bola!.id, testId, 8), [])).toEqual({ ok: true });
      expect((await testPage(bola!.id, testId))?.card).toMatchObject({ state: "closed", score: { right: 8 } });
      await Promise.all([countClosedTests(bola!.id), countClosedTests(bola!.id)]);
    });
    const events = (await readEvidence(bola!.id)).filter((e) => e.k === "answer");
    expect(events).toHaveLength(10);
    expect(new Set(events.map((e) => (e as { q: string }).q)).size).toBe(10);
    ({ analysis } = await testResults(await test()));
    // Twenty minutes before, nine after; the forty in between were not theirs.
    expect(analysis.students.find((s) => s.name === "Bola")).toMatchObject({ right: 8, minutes: 29, extra: 15 });
    // Handed in themselves this time: that is the end of it.
    expect(await add(["Bola"], 10, 2, true)).toMatchObject({ ok: false });

    // Deleting an account takes the student out of the test's list of who had time.
    expect((await test()).extra?.people).toHaveProperty(bola!.id);
    await classRepo().removeStudent(bola!.id);
    expect((await test()).extra?.people).not.toHaveProperty(bola!.id);
    expect((await test()).extra?.people).toHaveProperty(late.id);
  });

  it("holds the class's results for time given before closing, until it ends or the teacher ends it", async () => {
    const { teacher, students: [ada, bola], testId, add, test } = await sittingClass("Ada", "Bola");
    await as(ada!.who, async () => learn.handInTest(testId, await answersFor(ada!.id, testId, 10), []));
    at(50);
    expect(await add(["Bola"], 30, 0)).toMatchObject({ ok: true });
    at(65);
    expect(await testPage(ada!.id, testId)).toMatchObject({ review: null, card: { state: "closing", score: null } });
    expect(await add("everyone", 10, 1)).toMatchObject({ ok: false });
    await as(bola!.who, async () => expect(await learn.saveTest(testId, await answersFor(bola!.id, testId, 6), [])).toEqual({ ok: true }));
    await as(teacher.who, async () => expect(await teach.closeTestNow(testId)).toEqual({ ok: true }));
    at(66);
    expect(await runningPaper(bola!.id, testId)).toBeNull();
    expect((await testPage(ada!.id, testId))?.card.score).toMatchObject({ percent: 100 });
    expect((await testResults(await test())).analysis.students.map((s) => [s.name, s.right, s.extra])).toEqual([["Ada", 10, 0], ["Bola", 6, 30]]);
  });

  it("counts a reopened attempt once when its test is deleted under it", async () => {
    const { teacher, students: [ada], testId, add } = await sittingClass("Ada");
    at(61);
    await countClosedTests(ada!.id);
    expect(await add(["Ada"], 15, 0, true)).toMatchObject({ ok: true });
    await as(ada!.who, async () => expect(await learn.saveTest(testId, await answersFor(ada!.id, testId, 8), [])).toEqual({ ok: true }));
    await as(teacher.who, () => went(teach.deleteTest(testId)));
    expect((await readEvidence(ada!.id)).filter((e) => e.k === "answer")).toHaveLength(10);
  });

  it("holds up with a class of forty", async () => {
    const teacher = await newTeacher();
    const room = await newClass(teacher.who);
    const ids = Array.from({ length: 40 }, (_, i) => `forty-${mode}-${i}`);
    const membership = await import("@/lib/server/classes/membership");
    const sitting = await import("@/lib/server/classes/sitting");
    for (const [i, id] of ids.entries()) expect(await membership.joinClass(id, room.code, `Student ${String(i + 1).padStart(2, "0")}`, true)).toMatchObject({ ok: true });
    const testId = await openTest(teacher.who, room.id);
    const now = Date.now();
    // Everyone presses start, saves and hands in together.
    const started = await Promise.all(ids.slice(0, 37).map((id) => sitting.startTest(id, testId, now)));
    expect(started.every((s) => s.ok)).toBe(true);
    const scores = ids.slice(0, 37).map((_, i) => i % 11);
    await Promise.all(ids.slice(0, 37).flatMap((id, i) => [answersFor(id, testId, scores[i]!).then((a) => sitting.saveAnswers(id, testId, a, [], now + MIN)), answersFor(id, testId, scores[i]!).then((a) => sitting.handIn(id, testId, a, [], now + (5 + (i % 10)) * MIN))]));
    const test = (await classRepo().getTest(testId))!;
    expect((await testProgress(test, now + 16 * MIN)).filter((r) => r.state === "handed-in")).toHaveLength(37);
    at(120);
    const { analysis } = await testResults(test);
    expect(analysis.students.map((s) => s.right)).toEqual(scores);
    expect(analysis.absent).toHaveLength(3);
    expect(analysis.average).toBe(Math.round(scores.reduce((a, b) => a + b * 10, 0) / 37));
    expect(analysis.bands.reduce((a, b) => a + b, 0)).toBe(37);
    const overview = await classOverview((await classRepo().getClass(room.id))!);
    expect(overview.rows).toHaveLength(40);
  });
});
