import { describe, expect, it } from "vitest";
import { cardFor, exactTotals, withYear } from "./cards";
import { correct } from "./correct";
import type { Marks, ReportCard, ResultScheme } from "./types";
import { workOut } from "./work-out";

const scheme: ResultScheme = { id: "s", name: "S", levels: [], parts: [{ key: "ca", name: "Test", max: 40 }, { key: "ex", name: "Exam", max: 60 }], bands: [{ grade: "A", min: 70, remark: "Excellent" }, { grade: "F", min: 0, remark: "Fail" }], positions: true, comparisons: true, ratings: [{ key: "r", name: "Neatness" }, { key: "q", name: "Honesty" }] };
const PHYSICS = { key: "physics", name: "Physics" };
const YORUBA = { key: "yoruba", name: "Yoruba" };
const m = (ca: Marks[string], ex: Marks[string]): Marks => ({ ca, ex });
function cardsFor(students: Array<{ id: string; marks: Record<string, Marks> }>): Map<string, ReportCard> {
  const about = { sheet: { scheme, year: "2026/2027", term: 0, nextTermStarts: null }, school: { name: "Unity", town: "Kano", region: "Kano" }, className: "Gold", level: "x", termName: "One", teacher: null, head: "Mrs A", now: "2026-12-18T10:00:00.000Z" };
  return new Map([...workOut({ scheme, subjects: [PHYSICS, YORUBA], students })].map(([id, r]) => [id, cardFor(about, { name: id, admissionNo: null }, r, { ratings: { r: 4 }, teacherComment: "Good" }, { opened: 0, present: 0, late: 0, absent: 0 })]));
}
const AT = "2027-01-05T08:00:00.000Z";
const three = () => cardsFor([{ id: "a", marks: { physics: m(12, 50) } }, { id: "b", marks: { physics: m(20, 45) } }, { id: "c", marks: { physics: m(30, 60), yoruba: m(20, 20) } }]);
const run = (cards: Map<string, ReportCard>, subject: typeof PHYSICS, marks: Marks, studentId = "a") => correct(cards, scheme, { studentId, subject, marks }, ["physics", "yoruba"], AT);
const ok = (r: ReturnType<typeof run>) => {
  if (typeof r === "string") throw new Error(r);
  return r;
};

describe("a finished card", () => {
  it("shows only what was rated and written, and no attendance where no register was kept", () => {
    expect(three().get("a")).toMatchObject({ ratings: [{ name: "Neatness", value: 4 }], teacherComment: { text: "Good", by: "" }, headComment: null, attendance: null });
  });
});

describe("correcting a published mark", () => {
  it("writes the old and new mark, and moves only places and class figures for others", () => {
    const cards = three();
    const r = ok(run(cards, PHYSICS, m(21, 50)));
    expect(r.said).toEqual(["Physics, Test: 12 changed to 21"]);
    expect(r.cards.get("a")).toMatchObject({ average: 71, position: 1, corrections: [{ at: AT, said: r.said[0] }] });
    expect(r.cards.get("a")!.subjects[0]).toMatchObject({ total: 71, grade: "A" });
    expect(r.cards.get("b")).toMatchObject({ average: 65, position: 2 + 0, corrections: [] });
  });
  it("leaves alone a card nothing moves on", () => {
    const none: ResultScheme = { ...scheme, positions: false, comparisons: false };
    const cards = new Map([...three()].map(([id, c]) => [id, { ...c, position: undefined, classAverage: undefined, subjects: c.subjects.map(({ key, name, marks, total, grade, remark }) => ({ key, name, marks, total, grade, remark })) } as ReportCard]));
    expect([...ok(correct(cards, none, { studentId: "a", subject: PHYSICS, marks: m(13, 50) }, [], AT)).cards.keys()]).toEqual(["a"]);
  });
  it("adds a subject that was left out, in the school's order, and takes one off", () => {
    const added = ok(run(three(), YORUBA, m(30, 30)));
    expect(added.said).toEqual(["Yoruba added: Test 30, Exam 30"]);
    expect(added.cards.get("a")!.subjects.map((s) => s.name)).toEqual(["Physics", "Yoruba"]);
    expect(added.cards.get("c")!.subjects[1]).toMatchObject({ total: 40, position: 2, classAverage: 50 });
    const off = ok(run(three(), YORUBA, m(null, null), "c"));
    expect(off.said).toEqual(["Yoruba taken off. It was Test 20, Exam 20"]);
    expect(off.cards.get("c")).toMatchObject({ outOf: 100, average: 90 });
  });
  it("refuses in words", () => {
    expect(run(three(), PHYSICS, m(12, 50))).toMatch(/Nothing/);
    expect(run(three(), PHYSICS, m(12, null))).toMatch(/every part/);
    expect(run(three(), PHYSICS, m(null, null))).toMatch(/no subjects/);
    expect(run(three(), PHYSICS, m(1, 1), "nobody")).toMatch(/no report card/);
  });
  it("moves a last-term card's year with an earlier term, once", () => {
    const base = three().get("a")!;
    const last = { ...base, yearAverage: 62, subjects: base.subjects.map((s) => ({ ...s, terms: [62, 62], yearAverage: 62 })) };
    const note = { at: AT, said: "Physics" };
    const moved = withYear(last, "a", [new Map([["a", { physics: 805 }]])], note)!;
    expect(moved.subjects[0]).toMatchObject({ terms: [81, 62], yearAverage: 71.3, position: base.subjects[0]!.position });
    expect(moved.corrections).toEqual([note]);
    expect(withYear(last, "a", [new Map([["a", { physics: 620 }]])], note)).toBeNull();
    expect(withYear(base, "a", [], note)).toBeNull();
    expect(exactTotals(base)).toEqual({ physics: 620 });
  });
});
