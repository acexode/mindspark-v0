import { describe, expect, it } from "vitest";
import { newInviteCode, readInviteCode, showInviteCode } from "./codes";
import { inSchoolOrder } from "./names";
import { maySee, type SchoolSight, type Viewer } from "./sight";

const classes = [{ id: "gold", classTeacherId: "bello" }, { id: "blue", classTeacherId: null }];
const teaching = [
  { classId: "gold", subjectKey: "maths", staffId: "obi" },
  { classId: "gold", subjectKey: "biology", staffId: "bello" },
  { classId: "blue", subjectKey: "maths", staffId: "obi" },
];
const as = (id: string, admin = false, leftAt: string | null = null): Viewer => ({ staff: { id, admin, leftAt }, teaching, classes });
const goldMaths = { classId: "gold", subjectKey: "maths" };
const ALL: SchoolSight[] = ["tests", "topics", "patterns", "exams", "list", "marks", "results", "register", "whole-school"];

describe("who sees what at a school", () => {
  it("a subject teacher sees their own subject in their own class, and no more", () => {
    expect(ALL.filter((w) => maySee(as("obi"), w, goldMaths))).toEqual(["tests", "topics", "patterns", "marks"]);
    expect(ALL.filter((w) => maySee(as("obi"), w, { classId: "gold", subjectKey: "biology" }))).toEqual([]);
    expect(maySee(as("obi"), "topics", { classId: "gold" })).toBe(false); // no subject named
  });

  it("a class teacher sees their class in every subject, but patterns only where they teach", () => {
    expect(ALL.filter((w) => maySee(as("bello"), w, goldMaths))).toEqual(["tests", "topics", "exams", "list", "marks", "results", "register"]);
    expect(maySee(as("bello"), "patterns", { classId: "gold", subjectKey: "biology" })).toBe(true);
    expect(ALL.filter((w) => maySee(as("bello"), w, { classId: "blue", subjectKey: "maths" }))).toEqual([]);
  });

  it("an administrator sees totals, lists and the school's own records, never one student's learning", () => {
    expect(ALL.filter((w) => maySee(as("head", true), w, goldMaths))).toEqual(["list", "marks", "results", "register", "whole-school"]);
  });

  it("someone who has left sees nothing", () => {
    expect(ALL.filter((w) => maySee(as("obi", true, "2027-01-10T00:00:00.000Z"), w, goldMaths))).toEqual([]);
  });
});

describe("invitation codes", () => {
  it("are read back however they are typed, and never look like a class code", () => {
    let n = 0;
    const code = newInviteCode((max) => (n += 7) % max);
    expect(readInviteCode(` ${showInviteCode(code).toLowerCase().replace(" ", "-")} `)).toBe(code);
    expect(readInviteCode("KHM4R7")).toBeNull();
  });
});

it("orders classes youngest first, arms after", () => {
  const list = [{ level: "B", arm: "10" }, { level: "B", arm: "2" }, { level: "A", arm: "Z" }];
  expect(inSchoolOrder(list, ["A", "B"]).map((c) => c.level + c.arm)).toEqual(["AZ", "B2", "B10"]);
});
