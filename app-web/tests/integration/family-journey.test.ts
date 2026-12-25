// @vitest-environment node
import { getPrivacyNotice } from "@/lib/content/legal";
import { describe, expect, it, vi } from "vitest";
import { busyWeek, lessonsFor, plantPrivateThings, PRIVATE } from "@/tests/helpers/family";
import { adult, makeSchool, PASSWORD, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

/**
 * Parents through the real actions, pages and view functions, in database mode: who can be linked and how, what each parent
 * is sent, and that a parent of one child reaches nothing of another's.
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
  notFound: () => {
    throw new Redirect("not found");
  },
}));
vi.setConfig({ testTimeout: 90_000, hookTimeout: 120_000 });

const parent = await import("@/features/family/server/parent-actions");
const child = await import("@/features/family/server/student-actions");
const { parentSignUp } = await import("@/features/family/server/sign-up");
const { agreeToNotice } = await import("@/features/privacy/server/actions");
const auth = await import("@/lib/server/auth");
const { parentAccess } = await import("@/lib/server/adults/access");
const { guardiansOf, linkGuardian, setGuardianConsent } = await import("@/lib/server/adults/guardians");
const { classRepo } = await import("@/lib/server/classes/store");
const { storesHolding } = await import("@/lib/server/erasure");
const { mustAgree } = await import("@/lib/server/family/consent");
const { childReport, childView, familyCards } = await import("@/lib/server/family/view");
const { waitingCodes } = await import("@/lib/server/family/student");
const { readProfileById, updateProfileById } = await import("@/lib/server/profile/store");
const { decodeExport } = await import("@/lib/server/portable/codec");
const { createInvite } = await import("@/lib/server/schools/invites");
const { allAbout, unseenAbout } = await import("@/lib/server/schools/log");
const { GET: download } = await import("@/app/(family)/family/[childId]/download/route");
const ReportPage = (await import("@/app/(family)/family/[childId]/report/page")).default;
const ChildPage = (await import("@/app/(family)/family/[childId]/page")).default;
const AccountPage = (await import("@/app/(family)/family/[childId]/account/page")).default;
const DeletePage = (await import("@/app/(family)/family/[childId]/delete/page")).default;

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
const params = (childId: string) => ({ params: Promise.resolve({ childId }) });
const accept = (code: string, agree = true) => went(parent.acceptCode({}, form({ code, ...(agree ? { agree: "on" } : {}) })));
const agreed = () => ({ at: new Date().toISOString(), noticeVersion: getPrivacyNotice().version });
const link = (a: Person, c: Person) => linkGuardian({ adultId: a.id, childId: c.id, via: "child", shares: null, consent: agreed() });
async function codeFrom(who: Person): Promise<string> {
  await who.enter();
  const made = await child.makeParentCode();
  if (!made.ok) throw new Error(made.message);
  return made.shown;
}
async function university(name: string): Promise<Person> {
  const who = await student(name);
  await updateProfileById(who.id, (p) => ({ ...p, educationLevel: "undergraduate", classLevel: "Year2", selectedSubjectIds: ["sec.mathematics"] }));
  return who;
}
async function pass(who: Person, childId: string) {
  await who.enter();
  const access = await parentAccess(childId);
  if (!access.ok) throw new Error(access.message);
  return access;
}

describe("parents", () => {
  useStoreMode("db");

  it("links with the child's own code: once, with the parent's agreement, and the child is told", async () => {
    const ada = await student("Ada Obi");
    const code = await codeFrom(ada);
    const mum = await adult("Mrs Obi");
    expect(await accept(code, false)).toContain("tick the box");
    expect(await guardiansOf(ada.id)).toEqual([]);
    expect(await accept(code)).toBe(`/family/${ada.id}`);
    expect(await guardiansOf(ada.id)).toMatchObject([{ adultId: mum.id, via: "child", shares: null, consent: { noticeVersion: getPrivacyNotice().version } }]);
    expect(await unseenAbout(ada.id)).toMatchObject([{ action: "guardian-linked", actorName: "Mrs Obi" }]);
    await adult("Someone Else");
    expect(await accept(code)).toContain("That code doesn't work");
  });

  it("a new code ends the old one, and a cancelled one is dead", async () => {
    const ada = await student("Ada");
    const first = await codeFrom(ada);
    const second = await codeFrom(ada);
    const third = await codeFrom(ada);
    await child.cancelParentCode();
    await adult("Mr Obi");
    for (const code of [first, second, third, "NOTACODE"]) expect(await accept(code)).toContain("That code doesn't work");
    expect(await guardiansOf(ada.id)).toEqual([]);
  });

  it("counts tries, and tells a student the code is not for them", async () => {
    await student("Bola");
    expect(await accept("AAAA-BBBB")).toContain("teachers, schools and parents");
    await adult("Guesser");
    const answers = [];
    for (let i = 0; i < 12; i++) answers.push(await accept("AAAABBBB"));
    expect(answers.at(-1)).toContain("lot of tries");
  });

  it("holds four adults at most, leaving the fifth's code unspent and nothing half done", async () => {
    const ada = await student("Ada");
    const code = await codeFrom(ada);
    for (let i = 0; i < 4; i++) await linkGuardian({ adultId: crypto.randomUUID(), childId: ada.id, via: "child", shares: null, consent: null });
    const fifth = await adult("Fifth");
    expect(await accept(code)).toContain("four adults");
    expect((await guardiansOf(ada.id)).some((g) => g.adultId === fifth.id)).toBe(false);
    expect(await allAbout(ada.id)).toEqual([]);
    expect(await waitingCodes(ada.id)).toHaveLength(1);
    await ada.enter();
    expect(await child.makeParentCode()).toMatchObject({ ok: false });
  });

  it("a school's slip links as from the school, and someone linked already does not use it up", async () => {
    const head = await adult("Head");
    const { school } = await makeSchool("Unity College", head);
    const ada = await student("Ada");
    const { code } = await createInvite({ grant: { kind: "guardian", childName: "Ada" }, createdBy: head.id, schoolId: school.id, childId: ada.id });
    const mum = await adult("Mum");
    await link(mum, ada);
    expect(await accept(code)).toBe(`/family/${ada.id}`);
    const dad = await adult("Dad");
    expect(await accept(code)).toBe(`/family/${ada.id}`);
    expect((await guardiansOf(ada.id)).find((g) => g.adultId === dad.id)?.via).toBe("school");
  });

  it("a parent makes the child's account, and the child's first log-in is short", async () => {
    const name = `tobi.${Date.now() % 100_000}`;
    const mum = await adult("Mrs Ade");
    const fields = { name: "Tobi Ade", classId: "SS2", username: name, way: "together", password: "jollof on sunday", subject: ["sec.mathematics", "sec.not-a-subject"], agree: "on" };
    expect((await parent.addChild({}, form({ ...fields, name: "", classId: "Year1", agree: "", password: "123" }))).errors).toMatchObject({ name: expect.any(String), classId: expect.any(String), password: expect.any(String), agree: expect.any(String) });
    const { made } = await parent.addChild({}, form(fields));
    expect(made).toMatchObject({ name: "Tobi", username: name, oneTime: null });
    expect((await auth.currentAccount())?.profileId).toBe(mum.id); // the parent is still signed in
    expect((await parent.addChild({}, form(fields))).errors).toEqual({ username: expect.stringContaining("taken") });
    expect(await readProfileById(made!.childId)).toMatchObject({ onboarded: true, educationLevel: "secondary", classLevel: "SS2", selectedSubjectIds: ["sec.mathematics"] });
    expect((await readProfileById(made!.childId))?.consent).toBeUndefined();
    expect(await guardiansOf(made!.childId)).toMatchObject([{ adultId: mum.id, via: "made", consent: { noticeVersion: getPrivacyNotice().version } }]);

    const second = await parent.addChild({}, form({ ...fields, username: `${name}.b`, way: "one-time", password: "" }));
    expect(second.made?.oneTime).toMatch(/^[a-z]+-[a-z]+-[a-z]+-\d{3}$/);
    expect(await auth.signIn(`${name}.b`, second.made!.oneTime!)).toMatchObject({ ok: true });
    expect((await auth.currentAccount())?.temporaryPassword).toBe(true);
    expect(await auth.signIn(name, "jollof on sunday")).toMatchObject({ ok: true });
    expect((await auth.currentAccount())?.temporaryPassword).toBe(false);

    // The child reads the notice, but isn't asked to vouch for the parent who made the account.
    expect(await mustAgree(made!.childId, await readProfileById(made!.childId))).toBe(true);
    expect(await went(agreeToNotice({}, form({ next: "/home" })))).toContain("tick the box");
    expect(await went(agreeToNotice({}, form({ notice: "on", next: "/home" })))).toBe("/home");
    expect(await mustAgree(made!.childId, await readProfileById(made!.childId))).toBe(false);
  });

  it("a parent of one child reaches nothing of another's", async () => {
    const [ada, chidi] = [await student("Ada"), await student("Chidi")];
    const mum = await adult("Mum");
    await link(mum, ada);
    expect((await familyCards({ id: mum.id })).map((c) => c.id)).toEqual([ada.id]);
    for (const id of [chidi.id, crypto.randomUUID(), "", "../x"]) {
      for (const page of [ChildPage, ReportPage, AccountPage, DeletePage]) expect(await went(page(params(id)))).toBe("not found");
      expect((await download(new Request("http://x"), params(id))).status).toBe(404);
      expect(await parent.resetChildPassword(id)).toMatchObject({ ok: false, message: "That page can't be found." });
      expect(await parent.unlinkChild(id)).toMatchObject({ ok: false, message: "That page can't be found." });
      expect(await parent.agreeFor({}, form({ child: id, agree: "on" }))).toEqual({ error: "That page can't be found." });
      expect(await parent.deleteChildAccount({}, form({ child: id, password: PASSWORD, understand: "on" }))).toEqual({ error: "That page can't be found." });
    }
    expect(await readProfileById(chidi.id)).not.toBeNull();
    // Nor can a child, or nobody at all.
    await ada.enter();
    expect(await parent.resetChildPassword(ada.id)).toMatchObject({ ok: false });
    expect((await download(new Request("http://x"), params(ada.id))).status).toBe(404);
  });

  it("sends a parent the week, the subjects and the report, and nothing private", async () => {
    const ada = await student("Ada Obi");
    const [finished, weak] = lessonsFor("sec.mathematics", "SS2");
    await busyWeek(ada.id, { finished: finished!.id, weak: weak!.id }, (p) => ({ ...p, selectedSubjectIds: ["sec.mathematics", "sec.physics"] }));
    await plantPrivateThings(ada.id);
    const mum = await adult("Mum");
    await link(mum, ada);
    const access = await pass(mum, ada.id);
    const view = await childView(access.child, access.link);
    expect(view.week).toMatchObject({ sentences: [`In the first week, Ada studied on 4 days and finished ${finished!.name}.`, `${weak!.name} still needs work.`] });
    expect(view.subjects?.going).toMatchObject([{ name: "Mathematics", needsPractice: weak!.name, strongest: finished!.name }]);
    expect(view.subjects?.notStarted).toEqual(["Physics"]);
    const report = await childReport(access.child, access.link);
    expect(report?.data).toMatchObject({ studentName: "Ada Obi", undergraduate: false });
    const cards = await familyCards({ id: mum.id });

    const response = await download(new Request("http://x"), params(ada.id));
    const file = await decodeExport(new Uint8Array(await response.arrayBuffer()));
    if (!file.ok) throw new Error(file.problem);
    expect(file.payload).toMatchObject({ materials: [], viva: [], boards: [], sessions: { homework: [], "teach-back": [] }, profile: { preferredName: "Ada Obi" } });
    expect(file.payload.evidence.length).toBeGreaterThan(5);
    for (const sent of [view, report, cards, file.payload]) expect(JSON.stringify(sent)).not.toContain(PRIVATE);
    for (const page of [ChildPage, ReportPage, AccountPage]) expect(JSON.stringify(await page(params(ada.id)), (key, value) => (key === "type" || key === "_owner" ? undefined : value))).not.toContain(PRIVATE);
  });

  it("a university student shares each thing alone, and can take it back or remove the parent", async () => {
    const obi = await university("Obi");
    const [finished, weak] = lessonsFor("sec.mathematics", "SS2");
    await busyWeek(obi.id, { finished: finished!.id, weak: weak!.id }, (p) => ({ ...p, academics: { scaleId: "ng-university-5", semesters: [{ id: "s1", year: 1, semester: 1, results: [{ id: "c", title: "Algebra", units: 3, grade: "A" }] }], updatedAt: new Date().toISOString() } }));
    const code = await codeFrom(obi);
    const dad = await adult("Dad");
    expect(await accept(code, false)).toBe(`/family/${obi.id}`); // no agreement to give for an adult
    expect((await guardiansOf(obi.id))[0]).toMatchObject({ consent: null, shares: { studyDays: false, results: false, report: false } });
    expect(await familyCards({ id: dad.id })).toMatchObject([{ sharesNothing: true, week: null, consent: "not-needed" }]);

    for (const studyDays of [false, true])
      for (const results of [false, true])
        for (const report of [false, true]) {
          const shares = { studyDays, results, report };
          await obi.enter();
          expect(await child.setParentShares(dad.id, shares)).toEqual({ ok: true });
          const access = await pass(dad, obi.id);
          const view = await childView(access.child, access.link);
          expect({ shares, days: view.days !== null, results: view.results !== null, subjects: view.subjects !== null, tests: view.tests }).toEqual({ shares, days: studyDays, results, subjects: report, tests: [] });
          const text = JSON.stringify(view);
          if (!report) expect(text).not.toContain(weak!.name);
          if (!studyDays) expect(text).not.toMatch(/studied on/);
          if (!results) expect(text).not.toMatch(/GPA/);
          const sheet = await childReport(access.child, access.link);
          expect(sheet !== null).toBe(report);
          if (sheet) expect([sheet.data.activity !== null, sheet.data.streak !== null, sheet.data.schoolResults !== null]).toEqual([studyDays, studyDays, results]);
          if (!report) expect(await went(ReportPage(params(obi.id)))).toBe("not found");
        }
    // None of the care of a child's account is a parent's here.
    expect((await download(new Request("http://x"), params(obi.id))).status).toBe(404);
    expect(await went(DeletePage(params(obi.id)))).toBe("not found");
    expect(await parent.resetChildPassword(obi.id)).toMatchObject({ ok: false });
    expect(await parent.deleteChildAccount({}, form({ child: obi.id, password: PASSWORD, understand: "on" }))).toMatchObject({ error: expect.stringContaining("University students") });

    await obi.enter();
    expect(await child.removeParentLink(dad.id)).toEqual({ ok: true });
    expect(await child.setParentShares(dad.id, { report: true })).toMatchObject({ ok: false });
    await dad.enter();
    expect(await parentAccess(obi.id)).toMatchObject({ ok: false, reason: "not-found" });
  });

  it("a student at school can't remove a parent or hide things; the parent can leave, and is shut out at once", async () => {
    const ada = await student("Ada");
    const mum = await adult("Mum");
    await link(mum, ada);
    await ada.enter();
    expect(await child.removeParentLink(mum.id)).toMatchObject({ ok: false, message: expect.stringContaining("your school") });
    expect(await child.setParentShares(mum.id, { report: false })).toMatchObject({ ok: false });
    expect(await guardiansOf(ada.id)).toHaveLength(1);
    await mum.enter();
    expect(await went(parent.unlinkChild(ada.id))).toBe("/family?unlinked=1");
    expect(await went(ChildPage(params(ada.id)))).toBe("not found");
    expect(await readProfileById(ada.id)).not.toBeNull();
    expect((await unseenAbout(ada.id)).map((e) => e.action)).toContain("guardian-removed");
  });

  it("makes a new one-time password: signs the child out, and tells them who", async () => {
    const ada = await student("Ada");
    const mum = await adult("Mrs Obi");
    await link(mum, ada);
    const made = await parent.resetChildPassword(ada.id);
    if (!made.ok) throw new Error(made.message);
    expect(await auth.signIn(ada.email, PASSWORD)).toMatchObject({ ok: false });
    expect(await auth.signIn(ada.email, made.password)).toMatchObject({ ok: true });
    expect((await auth.currentAccount())?.temporaryPassword).toBe(true);
    expect(await unseenAbout(ada.id)).toMatchObject([{ action: "password-reset", said: "Mrs Obi made a new one-time password for your account." }]);
    expect(JSON.stringify(await allAbout(ada.id))).not.toContain(made.password);
  });

  it("deletes the child's account only with the parent's own password", async () => {
    const ada = await student("Ada");
    const mum = await adult("Mum");
    await link(mum, ada);
    const del = (fields: Record<string, string>) => went(parent.deleteChildAccount({}, form({ child: ada.id, ...fields })));
    expect(await del({ password: PASSWORD })).toContain("Tick the box");
    expect(await del({ password: "not my password", understand: "on" })).toContain("isn't right");
    expect(await readProfileById(ada.id)).not.toBeNull();
    expect(await del({ password: PASSWORD, understand: "on" })).toBe("/family?deleted=1");
    expect(await storesHolding(ada.id)).toEqual([]);
    expect(await familyCards({ id: mum.id })).toEqual([]);
    expect((await auth.currentAccount())?.profileId).toBe(mum.id);
  });

  it("a changed notice asks everyone once, and a parent again for each child", async () => {
    const ada = await student("Ada");
    const old = { at: "2026-12-22T10:00:00.000Z", noticeVersion: "2026-12-22" };
    await updateProfileById(ada.id, (p) => ({ ...p, consent: { ...old, guardianAware: true, via: "signup" } }));
    expect(await mustAgree(ada.id, await readProfileById(ada.id))).toBe(true);
    expect(await went(agreeToNotice({}, form({ notice: "on" })))).toContain("parent or guardian"); // nobody linked: asked to vouch, as before

    const mum = await adult("Mum");
    await linkGuardian({ adultId: mum.id, childId: ada.id, via: "child", shares: null, consent: old });
    expect(await familyCards({ id: mum.id })).toMatchObject([{ consent: "due" }]);
    await parent.agreeFor({}, form({ child: ada.id, agree: "on" }));
    expect(await familyCards({ id: mum.id })).toMatchObject([{ consent: "given" }]);

    await ada.enter();
    expect(await went(agreeToNotice({}, form({ notice: "on" })))).toBe("/home");
    expect(await mustAgree(ada.id, await readProfileById(ada.id))).toBe(false);
    // The parent's agreement stops standing in when it is out of date; then somebody has to vouch again.
    await setGuardianConsent(mum.id, ada.id, old);
    expect(await mustAgree(ada.id, await readProfileById(ada.id))).toBe(true);

    await classRepo().putTeacher({ id: mum.id, name: "Mum", consent: old, createdAt: old.at });
    await mum.enter();
    expect(await parentAccess(ada.id)).toMatchObject({ ok: false, reason: "notice" });
    expect(await went(agreeToNotice({}, form({ notice: "on" })))).toBe("/family");
    expect(await parentAccess(ada.id)).toMatchObject({ ok: true });
  });

  it("signs a parent up with a username, and sends them to add a child", async () => {
    const { clearTestCookies } = await import("@/tests/helpers/cookie-jar");
    clearTestCookies();
    const fields = { name: "Baba Ada", identifier: `baba.${Date.now() % 100_000}`, password: "yam and egg stew", terms: "on" };
    expect(await went(parentSignUp({}, form({ ...fields, terms: "" })))).toContain("terms");
    expect(await went(parentSignUp({}, form(fields)))).toBe("/family/add");
    expect(await auth.currentAccount()).toMatchObject({ role: "adult", kind: "username" });
    expect(await auth.currentProfileId()).toBeNull();
  });
});

describe("with no database", () => {
  useStoreMode("file");
  it("none of it is there", async () => {
    await adult("Mum");
    const id = crypto.randomUUID();
    expect(await went(ChildPage(params(id)))).toBe("not found");
    expect(await parent.addChild({}, form({}))).toEqual({ errors: { form: "That page can't be found." } });
    expect(await accept("AAAABBBB")).toContain("can't be found");
    expect(await went(parentSignUp({}, form({})))).toContain("can't sign up here");
  });
});
