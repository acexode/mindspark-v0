// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";
import { usualSchemes } from "@/lib/domain/school-results/scheme";
import type { Marks } from "@/lib/domain/school-results/types";
import { getCountry } from "@/lib/content/countries";
import { adult, makeSchool, type Person } from "@/tests/helpers/school";
import { useStoreMode } from "@/tests/helpers/store-modes";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", async () => {
  const jar = await import("@/tests/helpers/cookie-jar");
  return { cookies: async () => jar.testCookies, headers: async () => jar.testHeaders };
});
vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });

const { schoolAccess } = await import("@/lib/server/schools/access");
const { sheetAccess } = await import("./access");
const { currentSheets, saveSchemes, schemesView } = await import("./sheets");
const { giveBack, handIn, saveMarks } = await import("./marks");
const { sheetView } = await import("./sheet-view");
const { saveNotes } = await import("./notes");
const { approve, openAgain, publish } = await import("./publish");
const { correctResult, lookAtCorrection } = await import("./corrections");
const { resultsAttention, schoolResults, teacherResults } = await import("./view");

const CLASS_OF = 60;
const failure = (r: { ok: boolean; message?: string }) => (r.ok ? "it worked" : r.message);
const can = <T extends { ok: boolean }>(pass: T) => {
  if (!pass.ok) throw new Error("no way in");
  return pass as Extract<T, { ok: true }>;
};

describe("a school's results, from the first mark to a correction", () => {
  useStoreMode("db");
  let head: Person, tutor: Person, other: Person, stranger: Person;
  let made: Awaited<ReturnType<typeof makeSchool>>;
  let ids: string[];
  let sheetId: string;
  let parts: [string, string, string];
  const calendar = { year: "2026/2027", term: 0, startsOn: "2026-09-14", endsOn: "2026-12-18" };
  const full = (a: Marks[string], b: Marks[string], c: Marks[string]): Marks => ({ [parts[0]]: a, [parts[1]]: b, [parts[2]]: c });
  const cells = (studentId: string, marks: Marks, was: Marks = {}) => Object.entries(marks).map(([partKey, now]) => ({ studentId, partKey, was: was[partKey] ?? null, now }));
  /** 60 students: 1st test, 2nd test and exam all move, so nobody ties by accident. */
  const typed = (i: number) => full(5 + (i % 15), 4 + (i % 16), 10 + ((i * 7) % 50));

  beforeAll(async () => {
    [head, tutor, other, stranger] = [await adult("Mrs Adeyemi"), await adult("Mr Sani"), await adult("Miss Eze"), await adult("Mr Bello")];
    made = await makeSchool("Unity College", head);
    const { repo, klass, listed } = made;
    const more = await repo.addStudents(Array.from({ length: CLASS_OF - 1 }, (_, i) => ({ classId: klass.id, name: `Student ${String(i + 1).padStart(2, "0")}`, admissionNo: `U${i + 1}` })));
    if (more === "taken") throw new Error("taken");
    ids = [listed.id, ...more.map((s) => s.id)];
    const sani = await repo.addStaff({ profileId: tutor.id, name: tutor.name, admin: false });
    const eze = await repo.addStaff({ profileId: other.id, name: other.name, admin: false });
    await repo.changeClass(klass.id, { classTeacherId: sani.id });
    await repo.setTeaching({ classId: klass.id, subjectKey: "maths", staffId: eze.id });
    await makeSchool("Crescent School", stranger);
  });
  const as = async (who: Person, need: "marks" | "results" | "decide", subject = "maths") => {
    await who.enter();
    return can(await sheetAccess(sheetId, need, subject));
  };

  it("offers the country's usual way, and opens a class's sheet with a copy of what the school sets", async () => {
    await head.enter();
    const before = can(await schoolAccess(made.school.id, "admin"));
    expect((await schoolResults(before)).notReady).toBe("no-scheme");
    const view = await schemesView(before);
    expect(view).toMatchObject({ suggested: true, uncovered: [], started: [] });
    expect(view.schemes.map((s) => s.levels)).toEqual([["SS2"]]);
    expect(failure(await saveSchemes(before, [{ ...view.schemes[0]!, parts: view.schemes[0]!.parts.slice(0, 2) }]))).toMatch(/marked below/);
    const saved = await saveSchemes(before, view.schemes.map((s) => ({ ...s, positions: true })));
    expect(saved).toMatchObject({ ok: true, kept: [] });
    await made.repo.changeSchool({ calendar });
    const pass = can(await schoolAccess(made.school.id, "admin"));
    const [one, two] = await Promise.all([currentSheets(pass, [made.klass]), currentSheets(pass, [made.klass])]);
    expect(one[0]!.id).toBe(two[0]!.id);
    sheetId = one[0]!.id;
    parts = one[0]!.scheme.parts.map((p) => p.key) as typeof parts;
  });

  it("lets in only who should be", async () => {
    await other.enter();
    expect((await sheetAccess(sheetId, "marks", "maths")).ok).toBe(true);
    expect((await sheetAccess(sheetId, "marks", "yoruba")).ok).toBe(false);
    expect((await sheetAccess(sheetId, "marks")).ok).toBe(false);
    expect((await sheetAccess(sheetId, "results")).ok).toBe(false);
    await tutor.enter();
    expect((await sheetAccess(sheetId, "results")).ok).toBe(true);
    expect((await sheetAccess(sheetId, "decide")).ok).toBe(false);
    await stranger.enter();
    for (const need of ["marks", "results", "decide"] as const) expect(await sheetAccess(sheetId, need, "maths")).toMatchObject({ ok: false, reason: "not-found" });
    expect(await sheetAccess("nothing", "results")).toMatchObject({ ok: false, reason: "not-found" });
  });

  it("a new way of marking reaches a sheet with no marks, and never one that has some", async () => {
    await head.enter();
    const pass = can(await schoolAccess(made.school.id, "admin"));
    const now = (await schemesView(pass)).schemes;
    const first = now[0]!;
    expect(await saveSchemes(pass, [{ ...first, parts: first.parts.map((p, i) => ({ ...p, name: i === 0 ? "CA 1" : p.name })) }])).toMatchObject({ ok: true, kept: [] });
    expect((await pass.repo.sheetById(sheetId))!.scheme.parts[0]).toEqual({ ...first.parts[0]!, name: "CA 1" });
    const teacher = await as(other, "marks");
    expect((await saveMarks(teacher, "maths", cells(ids[0]!, typed(0)))).ok).toBe(true);
    await head.enter();
    const again = can(await schoolAccess(made.school.id, "admin"));
    expect((await schemesView(again)).started).toEqual(["SS2 Gold"]);
    expect(await saveSchemes(again, [{ ...first, positions: false }])).toMatchObject({ ok: true, kept: ["SS2 Gold"] });
    expect((await pass.repo.sheetById(sheetId))!.scheme.positions).toBe(true);
  });

  it("keeps what two people type at once, and shows who was second to the same cell", async () => {
    const teacher = await as(other, "marks");
    const [x, y] = [ids[1]!, ids[2]!];
    await Promise.all([saveMarks(teacher, "maths", cells(x, { [parts[0]]: 11 })), saveMarks(teacher, "maths", cells(x, { [parts[1]]: 12 })), saveMarks(teacher, "maths", cells(y, { [parts[0]]: 13 }))]);
    const after = await saveMarks(teacher, "maths", []);
    expect(after).toMatchObject({ ok: true, marks: { [x]: { [parts[0]]: 11, [parts[1]]: 12 }, [y]: { [parts[0]]: 13 } } });
    const second = await saveMarks(teacher, "maths", [...cells(x, { [parts[0]]: 15 }), ...cells(y, { [parts[1]]: 9 })]);
    expect(second).toMatchObject({ ok: true, clashes: [{ studentId: x, partKey: parts[0], theirs: 11 }] });
    expect(second.ok && second.marks[y]![parts[1]]).toBe(9);
    // The same save sent twice, because the first answer was lost, is no clash.
    expect(await saveMarks(teacher, "maths", cells(y, { [parts[1]]: 9 }))).toMatchObject({ ok: true, clashes: [] });
  });

  it("refuses a mark out of range, and says which students aren't on the list any more", async () => {
    const teacher = await as(other, "marks");
    expect(failure(await saveMarks(teacher, "maths", cells(ids[3]!, { [parts[0]]: 21 })))).toMatch(/out of 20/);
    expect(failure(await saveMarks(teacher, "maths", cells(ids[3]!, { [parts[0]]: 10.25 })))).toMatch(/out of range/);
    expect(await saveMarks(teacher, "maths", [...cells("somebody", { [parts[0]]: 3 }), ...cells(ids[3]!, { nothing: 3 })])).toMatchObject({ ok: true, clashes: [], gone: ["somebody"] });
  });

  it("hands in only when every gap has been answered by name", async () => {
    const teacher = await as(other, "marks");
    const now = await saveMarks(teacher, "maths", []);
    const there = now.ok ? now.marks : {};
    // Everyone but the last two; the one before them has no exam mark.
    await saveMarks(teacher, "maths", ids.slice(1, -1).flatMap((id, i) => cells(id, { ...typed(i + 1), ...(i === ids.length - 3 ? { [parts[2]]: null } : {}) }, there[id])));
    const asked = await handIn(teacher, "maths", []);
    expect(asked).toMatchObject({ ok: false, gaps: { parts: [{ studentId: ids.at(-2), missing: [{ key: parts[2] }] }], without: [{ studentId: ids.at(-1) }] } });
    await saveMarks(teacher, "maths", cells(ids.at(-2)!, { [parts[2]]: "absent" }));
    expect((await handIn(teacher, "maths", [])).ok).toBe(false); // the one with no marks at all hasn't been agreed to
    expect(await handIn(teacher, "maths", [ids.at(-1)!])).toEqual({ ok: true });
    expect(failure(await handIn(teacher, "maths", [ids.at(-1)!]))).toMatch(/handed in/);
  });

  it("leaves a subject with a part missing out of the class's totals until it is whole", async () => {
    const teacher = await as(other, "marks");
    await saveMarks(teacher, "yoruba", cells(ids[40]!, { [parts[0]]: 12 }));
    const line = async () => (await sheetView(await as(tutor, "results"))).students.find((s) => s.id === ids[40])!;
    expect((await line()).cells.yoruba).toBeUndefined();
    expect((await line()).average).toBe((await line()).cells.maths?.total ?? null);
    await saveMarks(teacher, "yoruba", cells(ids[40]!, { [parts[0]]: null }, { [parts[0]]: 12 }));
  });

  it("a save on its way when the subject is handed in is in before it or refused, never after", async () => {
    const teacher = await as(tutor, "marks", "yoruba");
    await saveMarks(teacher, "yoruba", ids.slice(0, 30).flatMap((id, i) => cells(id, typed(i + 3))));
    const without = ids.slice(30);
    const before = typed(3)[parts[0]]!;
    const [save, hand] = await Promise.all([saveMarks(teacher, "yoruba", [{ studentId: ids[0]!, partKey: parts[0], was: before, now: 19 }]), handIn(teacher, "yoruba", without)]);
    expect(hand.ok).toBe(true);
    const kept = (await made.repo.scores({ sheetIds: [sheetId], subjectKey: "yoruba" })).find((s) => s.studentId === ids[0])!.marks[parts[0]];
    expect(kept).toBe(save.ok ? 19 : before);
    expect(await saveMarks(teacher, "yoruba", cells(ids[0]!, { [parts[0]]: 1 }, { [parts[0]]: kept! }))).toMatchObject({ ok: false, closed: true });
    expect(await giveBack(teacher, "yoruba")).toEqual({ ok: true });
    expect((await saveMarks(teacher, "yoruba", [])).ok).toBe(true);
    expect(await handIn(teacher, "yoruba", without)).toEqual({ ok: true });
  });

  it("takes ratings and comments, and keeps the head's for an administrator", async () => {
    const teacher = await as(tutor, "results");
    const [a, b] = teacher.sheet.scheme.ratings.map((r) => r.key) as [string, string];
    await Promise.all([saveNotes(teacher, [{ studentId: ids[0]!, ratings: { [a]: 5 } }]), saveNotes(teacher, [{ studentId: ids[0]!, ratings: { [b]: 3 }, teacherComment: "Works hard and helps others." }])]);
    expect((await made.repo.cards(sheetId)).find((c) => c.studentId === ids[0])!.notes).toEqual({ ratings: { [a]: 5, [b]: 3 }, teacherComment: "Works hard and helps others." });
    expect(failure(await saveNotes(teacher, [{ studentId: ids[0]!, headComment: "Good" }]))).toMatch(/administrator/);
    expect(failure(await saveNotes(teacher, [{ studentId: ids[0]!, ratings: { [a]: 6 } }]))).toMatch(/1 to 5/);
    expect(failure(await saveNotes(teacher, [{ studentId: ids[0]!, teacherComment: "Call 08031234567" }]))).toMatch(/phone number/);
    const boss = await as(head, "decide");
    expect((await saveNotes(boss, [{ studentId: ids[0]!, headComment: "An excellent result." }])).ok).toBe(true);
  });

  it("approves only what is handed in, and closes it to everyone until it is opened again", async () => {
    const boss = await as(head, "decide");
    expect(failure(await publish(boss))).toMatch(/Approve/);
    await giveBack(boss, "maths");
    expect(failure(await approve(boss, { nextTermStarts: null, leaveOff: [] }))).toBe("Mathematics has marks but hasn't been handed in.");
    await handIn(boss, "maths", [ids.at(-1)!]);
    expect(failure(await approve(boss, { nextTermStarts: "2026-12-01", leaveOff: [] }))).toMatch(/after this one ends/);
    expect((await resultsAttention(boss, Date.parse("2026-12-10"))).map((a) => a.id)).toEqual(["results-ready"]);
    expect(await approve(boss, { nextTermStarts: "2027-01-11", leaveOff: [] })).toEqual({ ok: true });
    expect(failure(await giveBack(boss, "maths"))).toMatch(/approved/);
    expect(failure(await saveNotes(boss, [{ studentId: ids[0]!, teacherComment: "Changed" }]))).toMatch(/approved/);
    expect(await openAgain(boss)).toEqual({ ok: true });
    expect(await approve(boss, { nextTermStarts: "2027-01-11", leaveOff: [] })).toEqual({ ok: true });
  });

  it("publishes sixty cards once, however many times it is pressed, and nothing changes them afterwards", async () => {
    const boss = await as(head, "decide");
    const both = await Promise.all([publish(boss), publish(boss)]);
    // The last student has no Mathematics and no Yoruba, so there is nothing to put on a card.
    expect(both.filter((r) => r.ok)).toEqual([{ ok: true, cards: CLASS_OF - 1 }]);
    expect(both.map(failure)).toContain("These results are already published.");
    const cards = await made.repo.cards(sheetId);
    const card = cards.find((c) => c.studentId === ids[0])!.card!;
    expect(card).toMatchObject({ v: 1, className: "SS2 Gold", termName: "First term", classSize: CLASS_OF - 1, nextTermStarts: "2027-01-11", student: { name: "Ada Obi" }, teacherComment: { by: "Mr Sani" }, headComment: { text: "An excellent result.", by: "Mrs Adeyemi" }, corrections: [], attendance: null });
    expect(card.subjects.map((s) => s.name)).toEqual(["Mathematics", "Yoruba"]);
    expect(card.parts[0]!.name).toBe("CA 1");
    await made.repo.changeStudent(ids[0]!, { name: "Ada Obi-Bello" });
    await made.repo.changeSchool({ name: "Unity Academy" });
    expect((await made.repo.cards(sheetId)).find((c) => c.studentId === ids[0])!.card).toEqual(card);
    const teacher = await as(other, "marks");
    expect(await saveMarks(teacher, "maths", cells(ids[0]!, { [parts[0]]: 1 }))).toMatchObject({ ok: false, closed: true });
  });

  it("corrects a mark: says first what changes, writes both marks down, and moves the others' places", async () => {
    const boss = await as(head, "decide");
    const before = new Map((await made.repo.cards(sheetId)).flatMap((c) => (c.card ? [[c.studentId, c.card] as const] : [])));
    const lowest = [...before].sort((a, b) => a[1].average - b[1].average)[0]![0];
    const line = before.get(lowest)!.subjects.find((s) => s.key === "maths")!;
    const sent = { studentId: lowest, subjectKey: "maths", was: line.marks, marks: { ...line.marks, [parts[2]]: 60 } };
    const look = can(await lookAtCorrection(boss, sent));
    expect(look.plan.others).toBeGreaterThan(0);
    expect(look.plan.said).toEqual([`Mathematics, Exam: ${String(line.marks[parts[2]])} changed to 60`]);
    expect((await made.repo.cards(sheetId)).find((c) => c.studentId === lowest)!.card).toEqual(before.get(lowest));
    expect(failure(await correctResult(boss, sent, look.plan.others + 1))).toMatch(/Look at what this changes/);
    expect((await correctResult(boss, sent, look.plan.others)).ok).toBe(true);
    const after = new Map((await made.repo.cards(sheetId)).flatMap((c) => (c.card ? [[c.studentId, c.card] as const] : [])));
    expect(after.get(lowest)!.corrections).toMatchObject([{ said: look.plan.said[0] }]);
    expect(after.get(lowest)!.position).toBeLessThan(before.get(lowest)!.position!);
    const moved = [...after].filter(([id, c]) => id !== lowest && JSON.stringify(c) !== JSON.stringify(before.get(id)));
    expect(moved.length).toBe(look.plan.others);
    for (const [id, c] of moved) expect(c).toMatchObject({ total: before.get(id)!.total, average: before.get(id)!.average, corrections: [], student: before.get(id)!.student, publishedAt: before.get(id)!.publishedAt });
    // Pressed twice, or by somebody looking at the old mark.
    expect(failure(await correctResult(boss, sent, look.plan.others))).toMatch(/Someone else corrected this/);
    expect((await made.repo.log()).filter((l) => l.action === "result-corrected")).toHaveLength(1);
    expect((await made.repo.scores({ sheetIds: [sheetId], subjectKey: "maths" })).find((s) => s.studentId === lowest)!.marks[parts[2]]).toBe(60);
  });

  it("undoes everything when one card in the middle can't be kept", async () => {
    const { repo } = made;
    const small = await repo.addClass({ level: "SS2", arm: "Silver" });
    if (small === "taken") throw new Error("taken");
    await repo.addTeaching([{ classId: small.id, subjectKey: "yoruba" }]);
    const [one] = (await repo.addStudents([{ classId: small.id, name: "Musa Lawal", admissionNo: null }])) as Array<{ id: string }>;
    await head.enter();
    const [sheet] = await currentSheets(can(await schoolAccess(made.school.id, "admin")), [small]);
    const boss = can(await sheetAccess(sheet!.id, "decide"));
    await saveMarks(boss, "yoruba", cells(one!.id, full(10, 10, 30)));
    await handIn(boss, "yoruba", []);
    await approve(boss, { nextTermStarts: null, leaveOff: [] });
    const broken = { ...boss, repo: { ...boss.repo, changeSheet: () => Promise.reject(new Error("the line went dead")) } };
    await expect(publish(broken)).rejects.toThrow("the line went dead");
    expect((await repo.cards(sheet!.id)).filter((c) => c.card)).toEqual([]);
    expect(await publish(boss)).toEqual({ ok: true, cards: 1 });
  });

  it("averages the year in the last term, and follows a correction to an earlier one", async () => {
    const { repo, klass } = made;
    const [one] = ids as [string];
    const play = async (term: number, marks: Marks) => {
      await repo.changeSchool({ calendar: { ...calendar, term, startsOn: "2027-01-11", endsOn: "2027-04-02" } });
      await head.enter();
      const [sheet] = await currentSheets(can(await schoolAccess(made.school.id, "admin")), [klass]);
      const boss = can(await sheetAccess(sheet!.id, "decide"));
      await saveMarks(boss, "maths", cells(one, marks));
      await handIn(boss, "maths", ids.slice(1));
      expect(await approve(boss, { nextTermStarts: null, leaveOff: ["yoruba"] })).toEqual({ ok: true });
      expect((await publish(boss)).ok).toBe(true);
      return (await repo.cards(sheet!.id)).find((c) => c.studentId === one)!.card!;
    };
    const first = (await repo.cards(sheetId)).find((c) => c.studentId === one)!.card!.subjects[0]!;
    expect((await play(1, full(10, 10, 40.5))).yearAverage).toBeUndefined();
    const last = await play(2, full(20, 20, 40));
    expect(last.subjects[0]!.terms).toEqual([first.total, 61, 80]);
    expect(last.subjects[0]!.yearAverage).toBe(Math.round(((first.total + 60.5 + 80) / 3) * 10) / 10);

    const boss = await as(head, "decide");
    const sent = { studentId: one, subjectKey: "maths", was: first.marks, marks: full(20, 20, 60) };
    const look = can(await lookAtCorrection(boss, sent));
    expect(look.plan.year).toBe("Third term");
    expect((await correctResult(boss, sent, look.plan.others)).ok).toBe(true);
    const third = (await repo.sheets({ year: calendar.year, term: 2 })).find((s) => s.classId === klass.id)!;
    const again = (await repo.cards(third.id)).find((c) => c.studentId === one)!.card!;
    expect(again.subjects[0]).toMatchObject({ terms: [100, 61, 80], yearAverage: 80.2 });
    expect(again.corrections).toHaveLength(1);
  });

  it("shows the terms before from the second term for a school that asks, and a correction reaches each later card", async () => {
    const { repo } = made;
    const klass = await repo.addClass({ level: "SS2", arm: "Bronze" });
    if (klass === "taken") throw new Error("taken");
    await repo.addTeaching([{ classId: klass.id, subjectKey: "maths" }]);
    const [one] = (await repo.addStudents([{ classId: klass.id, name: "Halima Sule", admissionNo: null }])) as Array<{ id: string }>;
    const before = (await repo.school())!.schemes;
    await repo.changeSchool({ schemes: before.map((s) => ({ ...s, earlierTerms: true, overall: true })), letterhead: { motto: "Light and truth" } });
    const sheets: string[] = [];
    const cardOf = async (term: number) => (await repo.cards(sheets[term]!)).find((c) => c.studentId === one!.id)!.card!;
    for (const [term, marks] of [full(10, 10, 30), full(10, 10, 40), full(20, 10, 40)].entries()) {
      await repo.changeSchool({ calendar: { ...calendar, term } });
      await head.enter();
      const [sheet] = await currentSheets(can(await schoolAccess(made.school.id, "admin")), [klass]);
      sheets.push(sheet!.id);
      const boss = can(await sheetAccess(sheet!.id, "decide"));
      await saveMarks(boss, "maths", cells(one!.id, marks));
      await handIn(boss, "maths", []);
      await approve(boss, { nextTermStarts: null, leaveOff: [] });
      expect((await publish(boss)).ok).toBe(true);
    }
    expect(await cardOf(0)).not.toHaveProperty("yearAverage");
    expect(await cardOf(0)).toMatchObject({ school: { motto: "Light and truth" }, overall: { grade: "C6" }, termEnded: calendar.endsOn });
    expect(await cardOf(1)).toMatchObject({ yearAverage: 55, yearSoFar: true, subjects: [{ terms: [50, 60] }] });
    expect(await cardOf(2)).toMatchObject({ yearAverage: 60, subjects: [{ terms: [50, 60, 70] }] });
    expect(await cardOf(2)).not.toHaveProperty("yearSoFar");

    const boss = can(await sheetAccess(sheets[0]!, "decide"));
    const sent = { studentId: one!.id, subjectKey: "maths", was: full(10, 10, 30), marks: full(10, 10, 60) };
    const look = can(await lookAtCorrection(boss, sent));
    expect(look.plan.year).toBe("Second term and Third term");
    expect((await correctResult(boss, sent, look.plan.others)).ok).toBe(true);
    expect(await cardOf(0)).toMatchObject({ overall: { grade: "A1" }, average: 80 });
    expect(await cardOf(1)).toMatchObject({ yearAverage: 70, yearSoFar: true, average: 60, corrections: [{ said: expect.stringContaining("average so far") }] });
    expect(await cardOf(2)).toMatchObject({ yearAverage: 70, corrections: [{ said: expect.stringContaining("year's average") }] });
    await repo.changeSchool({ schemes: before, letterhead: {} });
  });

  it("tells each person what is theirs to do", async () => {
    await made.repo.changeSchool({ calendar });
    await other.enter();
    expect(await teacherResults(other.id)).toMatchObject([{ school: "Unity Academy", notReady: null, own: [], marks: [{ key: "maths", className: "SS2 Gold", published: true }] }]);
    await tutor.enter();
    expect((await teacherResults(tutor.id))[0]!.own).toMatchObject([{ className: "SS2 Gold", stage: "published" }]);
    await head.enter();
    const all = await schoolResults(can(await schoolAccess(made.school.id, "admin")));
    expect(all.classes.map((c) => [c.className, c.stage])).toEqual([["SS2 Bronze", "published"], ["SS2 Gold", "published"], ["SS2 Silver", "published"]]);
    expect(all.others.map((o) => o.words)).toEqual(["Third term, 2026/2027", "Second term, 2026/2027"]);
  });

  it("starts a country's usual schemes with places off", () => {
    let n = 0;
    const all = usualSchemes(getCountry("NG").results, ["JSS1", "SS3"], () => String((n += 1)));
    expect(all.map((s) => [s.levels, s.positions])).toEqual([[["JSS1"], false], [["SS3"], false]]);
  });
});
