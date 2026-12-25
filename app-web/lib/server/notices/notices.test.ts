// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { adult, makeSchool, student, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const { linkGuardian, unlinkGuardian } = await import("@/lib/server/adults/guardians");
const { decideSchool } = await import("@/lib/server/schools/repo");
const { markNoticeOpen, previewNotice, sendTheNotice, takeNoticeBack } = await import("@/features/notices/server/notice-actions");
const { noticesOf } = await import("./read");
const { sentNotices } = await import("./send");
const { updateProfileById } = await import("@/lib/server/profile/store");

/** Unity: Ada in SS2 Gold, Tobi and Musa in JSS1. Mrs Obi is Ada's and Tobi's parent, Mr Musa is Musa's, and Mr Bello runs Crescent. */
describe("who gets a notice", () => {
  useStoreMode("db");
  type Made = Awaited<ReturnType<typeof makeSchool>>;
  let unity: Made, crescent: Made, head: Person, bello: Person, teacher: Person, mum: Person, dad: Person, ada: Person, tobi: Person, musa: Person;
  let junior = "";
  const rows: Record<string, string> = {};
  let n = 0;

  beforeAll(async () => {
    [head, bello, teacher, mum, dad] = [await adult("Mrs Adeyemi"), await adult("Mr Bello"), await adult("Samuel Sani"), await adult("Mrs Obi"), await adult("Mr Musa")];
    [ada, tobi, musa] = [await student("Ada"), await student("Tobi"), await student("Musa")];
    [unity, crescent] = [await makeSchool("Unity College", head), await makeSchool("Crescent Academy", bello)];
    const klass = await unity.repo.addClass({ level: "JSS1", arm: "" });
    if (klass === "taken") throw new Error("taken");
    junior = klass.id;
    await unity.repo.addStaff({ profileId: teacher.id, name: "Samuel Sani", admin: false });
    await unity.repo.changeStudent(unity.listed.id, { profileId: ada.id }); // nobody here has agreed to share their learning
    const made = await unity.repo.addStudents([{ classId: junior, name: "Obi Tobi", admissionNo: null }, { classId: junior, name: "Musa Musa", admissionNo: null }, { classId: junior, name: "No Account", admissionNo: null }]);
    if (made === "taken") throw new Error("taken");
    Object.assign(rows, { tobi: made[0]!.id, musa: made[1]!.id });
    await unity.repo.changeStudent(rows.tobi!, { profileId: tobi.id });
    await unity.repo.changeStudent(rows.musa!, { profileId: musa.id });
    for (const [parent, child] of [[mum, ada], [mum, tobi], [dad, musa]] as const) await linkGuardian({ adultId: parent.id, childId: child.id, via: "school", shares: null, consent: null });
  });

  const draft = (who: string, classIds?: string[]) => ({ title: `Notice ${++n}`, body: "School closes on Friday.\nCollect them by noon.", who, whole: !classIds, classIds: classIds ?? [] });
  const send = async (who: string, classIds?: string[], made = unity, by = head) => {
    await by.enter();
    const d = draft(who, classIds);
    const sent = await sendTheNotice(made.school.id, d);
    if (!sent.ok) throw new Error(sent.message);
    return { ...d, id: sent.id };
  };
  const titles = async (person: Person, part: "student" | "parent" | "staff") => {
    const { now, earlier } = await noticesOf(person.id, part);
    return [...now, ...earlier].map((x) => x.title);
  };
  /** Everyone who has this one, by name; a person who has it twice is there twice. */
  const holders = async (title: string) => {
    const all: Array<[Person, "student" | "parent" | "staff"]> = [[ada, "student"], [tobi, "student"], [musa, "student"], [mum, "parent"], [dad, "parent"], [head, "staff"], [teacher, "staff"], [bello, "staff"], [mum, "staff"], [head, "parent"]];
    const has = await Promise.all(all.map(async ([p, part]) => (await titles(p, part)).filter((t) => t === title).map(() => p.name)));
    return has.flat().sort();
  };

  it("students, parents, both or staff; the whole school or some classes; each once", async () => {
    expect(await holders((await send("students-and-parents")).title)).toEqual(["Ada", "Mr Musa", "Mrs Obi", "Musa", "Tobi"]);
    expect(await holders((await send("students")).title)).toEqual(["Ada", "Musa", "Tobi"]);
    expect(await holders((await send("parents")).title)).toEqual(["Mr Musa", "Mrs Obi"]);
    expect(await holders((await send("staff")).title)).toEqual(["Mrs Adeyemi", "Samuel Sani"]);
    expect(await holders((await send("students", [unity.klass.id])).title)).toEqual(["Ada"]);
    expect(await holders((await send("parents", [unity.klass.id])).title)).toEqual(["Mrs Obi"]);
    expect(await holders((await send("parents", [unity.klass.id, junior])).title)).toEqual(["Mr Musa", "Mrs Obi"]); // two children, two classes, once
    expect(await holders((await send("students-and-parents", [junior])).title)).toEqual(["Mr Musa", "Mrs Obi", "Musa", "Tobi"]);
  });

  it("another school's never appears, nor one of its classes in ours", async () => {
    const { title } = await send("students-and-parents", undefined, crescent, bello);
    const forStaff = await send("staff", undefined, crescent, bello);
    expect(await holders(title)).toEqual([]);
    expect(await holders(forStaff.title)).toEqual(["Mr Bello"]);
    await head.enter();
    expect(await sendTheNotice(unity.school.id, draft("parents", [crescent.klass.id]))).toMatchObject({ ok: false });
    expect(await sendTheNotice(crescent.school.id, draft("parents"))).toMatchObject({ ok: false, reason: "not-found" });
    expect(await takeNoticeBack(crescent.school.id, forStaff.id)).toMatchObject({ ok: false });
    expect(await takeNoticeBack(unity.school.id, forStaff.id)).toMatchObject({ ok: false });
    expect(await titles(bello, "staff")).toContain(forStaff.title);
  });

  it("only administrators send, and only once the school is approved", async () => {
    for (const who of [teacher, mum, ada]) {
      await who.enter();
      expect(await sendTheNotice(unity.school.id, draft("students")), who.name).toMatchObject({ ok: false });
      expect(await previewNotice(unity.school.id, draft("students")), who.name).toMatchObject({ ok: false });
    }
    const { title } = await send("staff", undefined, crescent, bello);
    const { getDb } = await import("@/lib/server/db/client");
    const { schools } = await import("@/lib/server/db/schema");
    const { eq } = await import("drizzle-orm");
    await (await getDb()).update(schools).set({ status: "waiting" }).where(eq(schools.id, crescent.school.id));
    expect(await sendTheNotice(crescent.school.id, draft("staff"))).toMatchObject({ ok: false, reason: "waiting" });
    expect(await titles(bello, "staff")).not.toContain(title);
    await decideSchool(crescent.school.id, "approved", "test");
  });

  it("someone who left, or is no longer linked, has none from that moment", async () => {
    const { title } = await send("students-and-parents", [junior]);
    await unity.repo.changeStudents([rows.musa!], { classId: null, leftAt: new Date().toISOString() });
    expect(await holders(title)).toEqual(["Mrs Obi", "Tobi"]);
    await unlinkGuardian(mum.id, tobi.id);
    expect(await holders(title)).toEqual(["Tobi"]);
    await linkGuardian({ adultId: mum.id, childId: tobi.id, via: "school", shares: null, consent: null });
    await unity.repo.changeStudents([rows.musa!], { classId: junior, leftAt: null });
    const forStaff = await send("staff");
    const samuel = (await unity.repo.staffByProfile(teacher.id))!;
    await unity.repo.changeStaff(samuel.id, { leftAt: new Date().toISOString() });
    expect(await holders(forStaff.title)).toEqual(["Mrs Adeyemi"]);
    await unity.repo.changeStaff(samuel.id, { leftAt: null });
  });

  it("a university student's parent is sent nothing by a school", async () => {
    const { title } = await send("parents", [junior]);
    await updateProfileById(musa.id, (p) => ({ ...p, educationLevel: "undergraduate" }));
    expect(await holders(title)).toEqual(["Mrs Obi"]);
    await head.enter();
    expect(await previewNotice(unity.school.id, draft("parents", [junior]))).toMatchObject({ ok: true, reach: { parents: 1 } });
    await updateProfileById(musa.id, (p) => ({ ...p, educationLevel: "secondary" }));
  });

  it("says before sending who it reaches and who it misses, with the words put in order", async () => {
    await head.enter();
    expect(await previewNotice(unity.school.id, { ...draft("students-and-parents"), title: "  Closing   day ", body: "One\n\n\n\nTwo " })).toEqual({
      ok: true,
      title: "Closing day",
      body: "One\n\nTwo",
      audience: { who: "students-and-parents", classIds: [] },
      to: "Students and parents, whole school",
      reach: { students: 3, parents: 2, staff: 0, withoutLogIn: 1, withoutParent: 1, canOpen: 5 },
    });
    expect(await previewNotice(unity.school.id, { ...draft("parents", []), title: "", body: "" })).toMatchObject({ ok: false, errors: { title: expect.any(String), body: expect.any(String), classes: "Choose at least one class." } });
    expect(await sendTheNotice(unity.school.id, { ...draft("everybody") })).toMatchObject({ ok: false });
  });

  it("is new until it is opened, by that person only; the school is told how many", async () => {
    const { title, id } = await send("students-and-parents");
    const isNew = async (p: Person, part: "student" | "parent") => (await noticesOf(p.id, part)).now.find((x) => x.title === title)?.isNew;
    expect(await isNew(ada, "student")).toBe(true);
    await ada.enter();
    await markNoticeOpen(unity.school.id, id);
    await markNoticeOpen(unity.school.id, id);
    expect([await isNew(ada, "student"), await isNew(tobi, "student"), await isNew(mum, "parent")]).toEqual([false, true, true]);
    for (const p of [teacher, bello]) {
      await p.enter();
      await markNoticeOpen(unity.school.id, id); // not theirs to open
    }
    expect((await sentNotices(unity)).find((x) => x.id === id)!.opened).toBe("1 of 5 have opened it");
  });

  it("pressed twice, it goes once; taken back, it is gone for everyone at once and both are in the record", async () => {
    const first = await send("students-and-parents");
    const again = await sendTheNotice(unity.school.id, first);
    expect(again).toMatchObject({ ok: true, id: first.id });
    expect(await holders(first.title)).toHaveLength(5);
    await head.enter();
    expect(await takeNoticeBack(unity.school.id, first.id)).toEqual({ ok: true });
    expect(await takeNoticeBack(unity.school.id, first.id)).toEqual({ ok: true });
    expect(await holders(first.title)).toEqual([]);
    expect((await sentNotices(unity)).find((x) => x.id === first.id)!.takenBack).toEqual(expect.any(String));
    const said = (await unity.repo.log()).filter((e) => e.said.includes(`“${first.title}”`)).map((e) => e.action);
    expect(said.sort()).toEqual(["notice-sent", "notice-withdrawn"]);
  });
});
