import { describe, expect, it } from "vitest";
import { gapsIn, isMark, markText, placePaste, readMark, scaledTo } from "./entry";
import type { ResultPart } from "./types";

const parts: ResultPart[] = [{ key: "t1", name: "1st test", max: 20 }, { key: "t2", name: "2nd test", max: 20 }, { key: "ex", name: "Exam", max: 60 }];
const lines = [
  { id: "a", name: "Bello Amina", admissionNo: "UC/001" },
  { id: "b", name: "Eze Tobi", admissionNo: "UC/002" },
  { id: "c", name: "Musa Sadiq", admissionNo: null },
  { id: "d", name: "Obi Ngozi", admissionNo: "UC/004" },
];
const cellsOf = (p: ReturnType<typeof placePaste>) => p.cells.map((c) => `${c.studentId}.${c.partKey}=${c.text}`);

describe("reading a mark", () => {
  it.each([["12", 12], [" 12.5 ", 12.5], ["12,5", 12.5], ["0", 0], ["", null], ["-", null], ["Abs", "absent"], ["a", "absent"], ["ABSENT", "absent"]])("%j", (text, mark) => expect(readMark(text, 20)).toEqual({ ok: true, mark }));
  it.each([["21", /out of 20/], ["12.25", /one decimal/], ["-3", /number, or Abs/], ["twelve", /number, or Abs/], ["1e1", /number, or Abs/]])("%j is refused in words", (text, why) => {
    const read = readMark(text, 20);
    expect(!read.ok && read.problem).toMatch(why);
  });
  it("comes back as it is shown", () => expect([null, "absent", 12.5, 0].map((m) => markText(m as never))).toEqual(["", "Abs", "12.5", "0"]));
  it("checks what a browser sent by the same rule", () => expect([12.5, 12.25, 21, -1, Number.NaN, "absent", null, "12", undefined].map((v) => isMark(v, 20))).toEqual([true, false, false, false, false, true, true, false, false]));
});

describe("pasting from a spreadsheet", () => {
  it("fills down from the cell that was clicked, and keeps blank lines in their place", () => {
    const p = placePaste("12\n\n14\n", { row: 0, part: 1 }, lines, parts);
    expect(cellsOf(p)).toEqual(["a.t2=12", "c.t2=14"]);
    expect(p).toMatchObject({ byName: false, over: 0, first: "Bello Amina", last: "Musa Sadiq" });
  });
  it("fills several columns, and leaves out what falls off the edge", () => {
    const p = placePaste("12\t13\t40\t99\r\n5\t6\t7\t99", { row: 3, part: 0 }, lines, parts);
    expect(cellsOf(p)).toEqual(["d.t1=12", "d.t2=13", "d.ex=40"]);
    expect(p).toMatchObject({ over: 1, wide: true });
  });
  it("fills the class and counts what is left when the column is longer than the class", () => {
    const p = placePaste("1\n2\n3\n4\n5\n6\n\n", { row: 0, part: 0 }, lines, parts);
    expect(cellsOf(p)).toEqual(["a.t1=1", "b.t1=2", "c.t1=3", "d.t1=4"]);
    expect(p).toMatchObject({ over: 2, wide: false });
  });
  it("skips a heading copied with the marks", () => expect(cellsOf(placePaste("Test 1\n12\n13", { row: 0, part: 0 }, lines, parts))).toEqual(["a.t1=12", "b.t1=13"]));
  it("gives each mark to its own student when names come with them, in any order and either way round", () => {
    const p = placePaste("Name\tExam\nTobi Eze\t41\nngozi OBI\t52\nSomeone Else\t9", { row: 0, part: 2 }, lines, parts);
    expect(cellsOf(p)).toEqual(["b.ex=41", "d.ex=52"]);
    expect(p).toMatchObject({ byName: true, unknown: ["Someone Else"] });
  });
  it("goes by admission number, and by surname and first name in two columns", () => {
    expect(cellsOf(placePaste("UC/004\t11\nUC/001\t12", { row: 2, part: 0 }, lines, parts))).toEqual(["d.t1=11", "a.t1=12"]);
    expect(cellsOf(placePaste("Musa\tSadiq\t11", { row: 0, part: 0 }, lines, parts))).toEqual(["c.t1=11"]);
  });
  it("won't guess between two students of the same name", () => {
    const twins = [{ id: "x", name: "Ali Musa", admissionNo: null }, { id: "y", name: "Musa Ali", admissionNo: null }];
    expect(placePaste("Musa Ali\t11", { row: 0, part: 0 }, twins, parts)).toMatchObject({ cells: [], unknown: ["Musa Ali"] });
  });
  it("carries Abs and wrong words as typed, for the cell to answer", () => expect(cellsOf(placePaste("Abs\n99\n7", { row: 0, part: 0 }, lines, parts))).toEqual(["a.t1=Abs", "b.t1=99", "c.t1=7"]));
});

it("names who has a gap and who has nothing", () => {
  const g = gapsIn(lines, { a: { t1: 1, t2: 2, ex: 3 }, b: { t1: 1, t2: null }, c: { t1: "absent", t2: "absent", ex: "absent" }, d: { t1: null } }, parts);
  expect(g.parts.map((p) => [p.name, p.missing.map((m) => m.name)])).toEqual([["Eze Tobi", ["2nd test", "Exam"]]]);
  expect(g.without.map((w) => w.name)).toEqual(["Obi Ngozi"]);
});

it("scales a class test to the part", () => expect([scaledTo(7, 10, 20), scaledTo(7, 15, 20), scaledTo(0, 10, 20), scaledTo(10, 10, 60), scaledTo(0, 0, 20)]).toEqual([14, 9, 0, 60, 0]));
