import { describe, expect, it } from "vitest";
import { cgpa, cgpaTrail, classFor, gradeForScore, semesterGpa } from "./gpa";
import { plannerFactors, rankPriorities } from "./priorities";
import { parseAcademics, parseGradingScale } from "./schema";
import { defaultPlan, gradeMix, mixWords, remainingWork, solveTarget } from "./target";
import type { AcademicSemester, CourseResult, GradingScale } from "./types";

export const FIVE: GradingScale = {
  id: "five",
  name: "Five",
  shortName: "5-point",
  institutionType: "university",
  maxPoint: 5,
  checked: false,
  grades: [
    { grade: "A", min: 70, point: 5 },
    { grade: "B", min: 60, point: 4 },
    { grade: "C", min: 50, point: 3 },
    { grade: "D", min: 45, point: 2 },
    { grade: "E", min: 40, point: 1 },
    { grade: "F", min: 0, point: 0 },
  ],
  classes: [
    { name: "First Class", min: 4.5 },
    { name: "Second Class Upper", min: 3.5 },
    { name: "Second Class Lower", min: 2.4 },
    { name: "Third Class", min: 1.5 },
    { name: "Pass", min: 1 },
  ],
};

let n = 0;
const r = (units: number, grade: string | null, extra: Partial<CourseResult> = {}): CourseResult => ({ id: `r${++n}`, title: `Course ${n}`, units, grade, ...extra });
const sem = (year: number, semester: 1 | 2, results: CourseResult[]): AcademicSemester => ({ id: `y${year}s${semester}`, year, semester, results });

describe("GPA and CGPA", () => {
  it.each([
    { results: [r(3, "A"), r(3, "B")], gpa: 4.5 },
    { results: [r(4, "A"), r(2, "C"), r(3, "F")], gpa: 2.89 }, // (20 + 6 + 0) / 9
    { results: [r(3, "A"), r(2, "Z")], gpa: 5 }, // unknown grade left out
    { results: [r(3, null)], gpa: null },
    { results: [r(0, "A"), r(2, "B")], gpa: 4 },
  ])("semester GPA $gpa", ({ results, gpa }) => {
    expect(semesterGpa(sem(1, 1, results), FIVE)).toBe(gpa);
  });

  it("weights CGPA by units across semesters, not by averaging GPAs", () => {
    const semesters = [sem(1, 1, [r(10, "A")]), sem(1, 2, [r(30, "C")])];
    // (50 + 90) / 40 = 3.5, while the mean of the two GPAs would be 4.
    expect(cgpa(semesters, FIVE)).toBe(3.5);
    expect(cgpaTrail(semesters, FIVE).map((t) => t.cgpa)).toEqual([5, 3.5]);
  });

  it("counts expected grades only in the what-if", () => {
    const semesters = [sem(1, 1, [r(3, "B")]), sem(1, 2, [r(3, null, { expected: "A" })])];
    expect(cgpa(semesters, FIVE)).toBe(4);
    expect(cgpa(semesters, FIVE, true)).toBe(4.5);
  });

  it.each([
    [5, "First Class"],
    [4.5, "First Class"],
    [4.49, "Second Class Upper"],
    [3.5, "Second Class Upper"],
    [2.4, "Second Class Lower"],
    [1.5, "Third Class"],
    [1, "Pass"],
    [0.99, null],
  ])("class of %s is %s", (value, name) => {
    expect(classFor(value, FIVE)?.name ?? null).toBe(name);
  });

  it("maps scores to grades by band", () => {
    expect(gradeForScore(FIVE, 70)?.grade).toBe("A");
    expect(gradeForScore(FIVE, 69.5)?.grade).toBe("B");
    expect(gradeForScore(FIVE, 44)?.grade).toBe("E");
    expect(gradeForScore(FIVE, -3)?.grade).toBe("F");
  });
});

describe("target solver", () => {
  const plan = { totalSemesters: 4, unitsPerSemester: 20 };
  const twoDone = [sem(1, 1, [r(10, "A"), r(10, "B")]), sem(1, 2, [r(10, "A"), r(10, "B")])]; // 180 points / 40 units = 4.5

  it("counts pending courses and semesters not yet entered", () => {
    expect(remainingWork(twoDone, plan)).toEqual({ units: 40, semesters: 2 });
    expect(remainingWork([...twoDone, sem(2, 1, [r(6, "A"), r(4, null)])], plan)).toEqual({ units: 24, semesters: 2 });
  });

  it("solves a reachable target exactly and rounds up", () => {
    const result = solveTarget({ semesters: twoDone, scale: FIVE, plan, target: 4.6 });
    // (4.6 × 80 − 180) / 40 = 4.7
    expect(result.status).toBe("reachable");
    expect(result.needed).toBe(4.7);
    expect(result.sentence).toBe("To finish with 4.60 you need an average of 4.70 over your remaining 2 semesters (40 units): about 70% of those units at A and the rest at B.");
  });

  it("rounds a repeating answer up, so 'at least' stays true", () => {
    const result = solveTarget({ semesters: twoDone, scale: FIVE, plan: { totalSemesters: 5, unitsPerSemester: 20 }, target: 4.6 });
    // (4.6 × 100 − 180) / 60 = 4.6666… → 4.67
    expect(result.needed).toBe(4.67);
  });

  it("says plainly when a target is out of reach, with the best possible finish", () => {
    const weak = [sem(1, 1, [r(20, "C")]), sem(1, 2, [r(20, "C")])]; // 3.0 over 40
    const result = solveTarget({ semesters: weak, scale: FIVE, plan, target: 4.5 });
    expect(result.status).toBe("out-of-reach");
    expect(result.needed).toBe(6);
    expect(result.best).toBe(4);
    expect(result.sentence).toContain("out of reach");
    expect(result.sentence).toContain("you would finish on 4.00");
  });

  it("treats a target needing exactly the top grade as reachable", () => {
    const result = solveTarget({ semesters: [sem(1, 1, [r(20, "C")])], scale: FIVE, plan: { totalSemesters: 2, unitsPerSemester: 20 }, target: 4 });
    expect(result.status).toBe("reachable");
    expect(result.needed).toBe(5);
    expect(result.mix && mixWords(result.mix)).toBe("a straight A average");
  });

  it("knows when a target is already secured", () => {
    const result = solveTarget({ semesters: twoDone, scale: FIVE, plan, target: 2 });
    expect(result.status).toBe("secured");
    expect(result.worst).toBe(2.25);
  });

  it("is reachable, not secured, when the current CGPA is above target but points are still to come", () => {
    const result = solveTarget({ semesters: twoDone, scale: FIVE, plan, target: 4.5 });
    expect(result.status).toBe("reachable");
    expect(result.needed).toBe(4.5);
  });

  it("handles a finished programme", () => {
    const fin = { totalSemesters: 2, unitsPerSemester: 20 };
    expect(solveTarget({ semesters: twoDone, scale: FIVE, plan: fin, target: 4.5 }).status).toBe("finished-met");
    expect(solveTarget({ semesters: twoDone, scale: FIVE, plan: fin, target: 4.6 }).status).toBe("finished-missed");
  });

  it("works with nothing entered yet", () => {
    const result = solveTarget({ semesters: [], scale: FIVE, plan, target: 3.5 });
    expect(result).toMatchObject({ status: "reachable", needed: 3.5, current: null });
  });

  it("finds the grade mix either side of the average", () => {
    expect(gradeMix(4.25, FIVE)).toMatchObject({ higher: { grade: "A" }, lower: { grade: "B" }, higherShare: 0.25 });
    expect(gradeMix(4, FIVE)).toMatchObject({ higher: { grade: "B" }, higherShare: 1 });
    expect(gradeMix(6, FIVE)).toBeNull();
  });

  it("defaults the plan from the programme length and the load so far", () => {
    expect(defaultPlan(twoDone, 5)).toEqual({ totalSemesters: 10, unitsPerSemester: 20 });
    expect(defaultPlan([], null)).toEqual({ totalSemesters: 8, unitsPerSemester: 20 });
  });
});

describe("priorities", () => {
  const semesters = [
    sem(1, 1, [r(3, "A")]),
    sem(1, 2, [
      r(4, null, { courseId: "ug.heavy", title: "Heavy", expected: "C" }),
      r(2, null, { courseId: "ug.light", title: "Light", expected: "C" }),
      r(3, null, { courseId: "ug.strong", title: "Strong" }),
      r(3, null, { title: "Elective" }),
    ]),
  ];
  const ranked = rankPriorities(semesters, FIVE, { "ug.strong": 90 });

  it("ranks by units × room to improve, ignoring published grades", () => {
    expect(ranked.map((p) => p.label)).toEqual(["Heavy", "Elective", "Light", "Strong"]);
    expect(ranked[0]).toMatchObject({ units: 4, room: 0.4, source: "expected" });
    expect(ranked[1]).toMatchObject({ source: "unknown", room: 0.5 });
    expect(ranked[3].room).toBeCloseTo(0.1);
    expect(ranked[3].source).toBe("mastery");
  });

  it("turns them into planner weights between 0.8 and 1.3, linked courses only", () => {
    const factors = plannerFactors(ranked);
    expect(factors["ug.heavy"]).toBe(1.3);
    expect(factors["ug.light"]).toBe(1.05);
    expect(factors["ug.strong"]).toBe(0.89);
    expect(Object.keys(factors)).toHaveLength(3);
    expect(plannerFactors(ranked.slice(0, 1))).toEqual({});
  });
});

describe("input checks", () => {
  it("accepts a sound state and refuses an oversized one", () => {
    const ok = { scaleId: "five", semesters: [sem(1, 1, [r(3, "A")])], updatedAt: "2026-12-21T10:00:00.000Z" };
    expect(parseAcademics(ok)?.semesters).toHaveLength(1);
    expect(parseAcademics({ ...ok, semesters: [sem(1, 1, [r(99, "A")])] })).toBeNull();
  });

  it("checks a custom scale's order and maximum", () => {
    expect(parseGradingScale({ ...FIVE, id: "custom", institutionType: "custom" })).not.toBeNull();
    expect(parseGradingScale({ ...FIVE, grades: [...FIVE.grades].reverse() })).toBeNull();
    expect(parseGradingScale({ ...FIVE, maxPoint: 4 })).toBeNull();
    expect(parseGradingScale({ ...FIVE, classes: [...FIVE.classes].reverse() })).toBeNull();
    expect(parseGradingScale({ ...FIVE, grades: FIVE.grades.map((g, i) => (i === 2 ? { grade: g.grade, point: g.point } : g)) })).toBeNull();
    expect(parseGradingScale({ ...FIVE, grades: FIVE.grades.map((g) => ({ grade: g.grade, point: g.point })) })).not.toBeNull();
  });
});
