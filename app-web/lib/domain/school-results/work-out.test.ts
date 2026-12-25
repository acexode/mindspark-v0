import { describe, expect, it } from "vitest";
import type { Marks, ResultScheme } from "./types";
import { gradeFor, missingParts, takesSubject, tenthsOf, workOut, type StudentMarks } from "./work-out";

const scheme: Pick<ResultScheme, "parts" | "bands" | "positions" | "comparisons"> = {
  parts: [{ key: "t1", name: "1st test", max: 20 }, { key: "t2", name: "2nd test", max: 20 }, { key: "ex", name: "Exam", max: 60 }],
  bands: [{ grade: "A", min: 70, remark: "Excellent" }, { grade: "C", min: 50, remark: "Good" }, { grade: "F", min: 0, remark: "Fail" }],
  positions: true,
  comparisons: true,
};
const MATHS = { key: "maths", name: "Mathematics", subjectId: "sec.mathematics" };
const YORUBA = { key: "yoruba", name: "Yoruba" };
const m = (t1: Marks[string], t2: Marks[string], ex: Marks[string]): Marks => ({ t1, t2, ex });
/** A student whose Mathematics comes to `total`. */
const got = (id: string, total: number): StudentMarks => ({ id, marks: { maths: m(0, Math.min(20, total % 60), total - Math.min(20, total % 60)) } });
const run = (students: StudentMarks[], extra: Partial<Parameters<typeof workOut>[0]> = {}) => workOut({ scheme, subjects: [MATHS, YORUBA], students, ...extra });

describe("working out results", () => {
  it("adds decimals up exactly", () => {
    expect(tenthsOf(m(0.1, 0.2, 0.3), scheme.parts)).toBe(6);
    expect(tenthsOf(m(12.3, "absent", null), scheme.parts)).toBe(123);
  });

  it("prints 69.5 as 70, gives it the grade that starts at 70, and still places it behind a true 70", () => {
    const r = run([{ id: "half", marks: { maths: m(10, 10, 49.5) } }, { id: "full", marks: { maths: m(10, 10, 50) } }, { id: "under", marks: { maths: m(10, 10, 49.4) } }]);
    expect(r.get("half")!.subjects[0]).toMatchObject({ total: 70, grade: "A", position: 2 });
    expect(r.get("full")!.subjects[0]).toMatchObject({ total: 70, grade: "A", position: 1 });
    expect(r.get("under")!.subjects[0]).toMatchObject({ total: 69, grade: "C", position: 3 });
  });

  it("shares places and skips the next: 1, 2, 2, 4", () => {
    const r = run([got("a", 90), got("b", 80), got("c", 80), got("d", 30)]);
    expect(["a", "b", "c", "d"].map((id) => r.get(id)!.position)).toEqual([1, 2, 2, 4]);
    expect(["a", "b", "c", "d"].map((id) => r.get(id)!.subjects[0]!.position)).toEqual([1, 2, 2, 4]);
  });

  it("places by the average before rounding, over the subjects each one takes", () => {
    const both = { id: "two", marks: { maths: m(20, 20, 21), yoruba: m(20, 20, 22) } }; // 61.5
    const one = { id: "one", marks: { maths: m(20, 20, 21.5) } }; // 61.5 over one subject: a true tie
    const near = { id: "near", marks: { maths: m(20, 20, 21.4) } };
    const r = run([both, one, near]);
    expect([r.get("two")!.position, r.get("one")!.position, r.get("near")!.position]).toEqual([1, 1, 3]);
    expect(r.get("two")).toMatchObject({ total: 123, outOf: 200, average: 61.5, classSize: 3 });
  });

  it("gives two students who both read 61.3 different places when they differ", () => {
    const subjects = ["a", "b", "c"].map((key) => ({ key, name: key }));
    const s = (id: string, last: number): StudentMarks => ({ id, marks: { a: m(20, 20, 21), b: m(20, 20, 21), c: m(20, 20, last) } });
    const r = workOut({ scheme, subjects, students: [s("x", 21.9), s("y", 22)] });
    expect([r.get("x")!.average, r.get("y")!.average]).toEqual([61.3, 61.3]);
    expect([r.get("x")!.position, r.get("y")!.position]).toEqual([2, 1]);
  });

  it("counts absent as 0, everywhere, and keeps the student in the class", () => {
    const r = run([{ id: "a", marks: { maths: m("absent", "absent", "absent") } }, { id: "b", marks: { maths: m("absent", 10, 40) } }]);
    expect(r.get("a")).toMatchObject({ total: 0, average: 0, position: 2, classSize: 2, classAverage: 25 });
    expect(r.get("a")!.subjects[0]).toMatchObject({ marks: m("absent", "absent", "absent"), total: 0, grade: "F", classAverage: 25, highest: 50, lowest: 0 });
    const all = run([{ id: "a", marks: { maths: m("absent", "absent", "absent") } }, { id: "b", marks: { maths: m("absent", "absent", "absent") } }]);
    expect([...all.values()].map((x) => x.position)).toEqual([1, 1]);
  });

  it("works for a class of one", () => {
    expect(run([got("only", 55)]).get("only")).toMatchObject({ position: 1, classSize: 1, average: 55, classAverage: 55 });
  });

  it("leaves out a subject nobody takes, and a student with no marks at all", () => {
    const r = run([got("a", 55), { id: "ghost", marks: {} }, { id: "blank", marks: { maths: m(null, null, null), yoruba: {} } }]);
    expect([...r.keys()]).toEqual(["a"]);
    expect(r.get("a")!.subjects.map((s) => s.key)).toEqual(["maths"]);
    expect(r.get("a")!.classSize).toBe(1);
    expect(run([])).toEqual(new Map());
  });

  it("compares a subject only among those who take it", () => {
    const r = run([{ id: "a", marks: { maths: m(20, 20, 60), yoruba: m(10, 10, 20) } }, got("b", 50)]);
    expect(r.get("a")!.subjects[1]).toMatchObject({ position: 1, classAverage: 40, highest: 40, lowest: 40 });
  });

  it("says nothing of places or the class unless the school asked for it", () => {
    const r = run([got("a", 55), got("b", 60)], { scheme: { ...scheme, positions: false, comparisons: false } }).get("a")!;
    for (const key of ["position", "classAverage"]) expect(r).not.toHaveProperty(key);
    for (const key of ["position", "classAverage", "highest", "lowest", "terms"]) expect(r.subjects[0]).not.toHaveProperty(key);
  });

  it("averages the year from the exact totals, skipping a term the subject wasn't taken", () => {
    const earlier = [new Map([["a", { maths: 695 }]]), new Map([["a", { maths: 600, yoruba: 500 }]])];
    const r = run([{ id: "a", marks: { maths: m(20, 20, 20), yoruba: m(20, 20, 20) } }, got("new", 40)], { earlier });
    expect(r.get("a")!.subjects[0]).toMatchObject({ terms: [70, 60, 60], yearAverage: 63.2 }); // 189.5 / 3, not 190 / 3
    expect(r.get("a")!.subjects[1]).toMatchObject({ terms: [null, 50, 60], yearAverage: 55 });
    expect(r.get("a")!.yearAverage).toBe(59.1);
    expect(r.get("new")!.subjects[0]).toMatchObject({ terms: [null, null, 40], yearAverage: 40 });
  });

  it("finds the parts someone still has no mark for", () => {
    expect(missingParts(m(12, null, 40), scheme.parts).map((p) => p.key)).toEqual(["t2"]);
    expect(missingParts(m("absent", 1, 2), scheme.parts)).toEqual([]);
    expect(missingParts(m(null, null, null), scheme.parts)).toEqual([]);
    expect(missingParts(undefined, scheme.parts)).toEqual([]);
    expect(takesSubject({ old: 5 }, scheme.parts)).toBe(false);
    expect(takesSubject({ t1: 0 }, scheme.parts)).toBe(true);
  });

  it("gives the bottom grade to 0", () => expect(gradeFor(0, scheme.bands).grade).toBe("F"));
});
