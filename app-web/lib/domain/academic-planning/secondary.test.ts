import { describe, expect, it } from "vitest";
import type { GradeBand } from "@/lib/domain/ssce/types";
import { ssceTarget, type SsceTargetInput } from "./ssce-target";
import { subjectLines, termAverage, termTrend, trendSentence } from "./terms";
import type { SchoolTerm } from "./types";

const BANDS: GradeBand[] = [
  { grade: "A1", min: 75, label: "Excellent" },
  { grade: "B2", min: 70, label: "Very good" },
  { grade: "B3", min: 65, label: "Good" },
  { grade: "C4", min: 60, label: "Credit" },
  { grade: "C5", min: 55, label: "Credit" },
  { grade: "C6", min: 50, label: "Credit" },
  { grade: "D7", min: 45, label: "Pass" },
  { grade: "E8", min: 40, label: "Pass" },
  { grade: "F9", min: 0, label: "Fail" },
];

const term = (id: string, classLevel: string, t: 1 | 2 | 3, scores: Record<string, number>): SchoolTerm => ({
  id,
  classLevel,
  term: t,
  results: Object.entries(scores).map(([name, score]) => ({ name, score })),
});

describe("term results", () => {
  const terms = [
    term("b", "SS2", 2, { Physics: 70, Mathematics: 58, English: 61 }),
    term("a", "SS2", 1, { Physics: 62, mathematics: 60 }),
    term("c", "SS1", 3, {}),
  ];

  it("leaves scores not typed yet out of the average and the subject lines", () => {
    const withBlank = [{ ...terms[0], results: [...terms[0].results, { name: "Chemistry", score: null }] }];
    expect(termAverage(withBlank[0].results)).toBe(63);
    expect(subjectLines(withBlank).map((l) => l.name)).not.toContain("Chemistry");
  });

  it("averages a term to one decimal place", () => {
    expect(termAverage(terms[0].results)).toBe(63);
    expect(termAverage([{ name: "x", score: 50 }, { name: "y", score: 55 }, { name: "z", score: 56 }])).toBe(53.7);
    expect(termAverage([])).toBeNull();
  });

  it("orders terms by class then term, and tracks the change", () => {
    const trend = termTrend(terms);
    expect(trend.map((t) => t.label)).toEqual(["SS1 Third term", "SS2 First term", "SS2 Second term"]);
    expect(trend.map((t) => t.change)).toEqual([null, null, 2]);
    expect(trendSentence(trend)).toBe("SS2 Second term: 63%, up 2 points on the term before.");
  });

  it("follows each subject across terms, matching names loosely", () => {
    const lines = subjectLines(terms);
    expect(lines.map((l) => [l.name, l.latest, l.change])).toEqual([
      ["Physics", 70, 8],
      ["English", 61, null],
      ["mathematics", 58, -2],
    ]);
  });

  it("speaks plainly with little data", () => {
    expect(trendSentence([])).toBe("Add a term's scores to see your average.");
    expect(trendSentence(termTrend([terms[1]]))).toContain("Add the next term");
  });
});

describe("WAEC/NECO grade targets", () => {
  const base: SsceTargetInput = {
    subjectName: "Physics",
    bands: BANDS,
    targetGrade: "B3",
    objectiveShare: 0.35,
    objective: { percent: 58, answered: 40 },
    answersToEstimate: 0,
    theoryAverage: null,
    termScore: null,
  };

  it("works out the theory marks needed from the objective estimate", () => {
    const t = ssceTarget(base);
    // (65 − 0.35 × 58) / 0.65 = 68.77 → 69
    expect(t).toMatchObject({ status: "reachable", overall: 65, theoryNeeded: 69 });
    expect(t.sentence).toBe("To get B3 or better in Physics you need about 65% across the papers. Keeping the objective paper at about 58%, that means about 69% of the theory marks.");
  });

  it("is on track when theory answers already average enough", () => {
    expect(ssceTarget({ ...base, theoryAverage: 72 }).status).toBe("on-track");
    expect(ssceTarget({ ...base, theoryAverage: 60 }).status).toBe("reachable");
  });

  it("asks to lift the objective paper when theory alone cannot reach the band", () => {
    const t = ssceTarget({ ...base, targetGrade: "A1", objective: { percent: 25, answered: 30 } });
    // theory needed = (75 − 8.75) / 0.65 = 101.9 → impossible; floor = (75 − 65) / 0.35 = 28.6 → 29
    expect(t).toMatchObject({ status: "lift-objective", objectiveFloor: 29, theoryNeeded: null });
    expect(t.sentence).toContain("at least 29%");
  });

  it("calls a target needing over 80% of the theory marks a stretch", () => {
    const t = ssceTarget({ ...base, objective: { percent: 28, answered: 36 } });
    expect(t).toMatchObject({ status: "stretch", theoryNeeded: 85 });
  });

  it("never asks for a negative share of theory", () => {
    const t = ssceTarget({ ...base, targetGrade: "E8", objective: { percent: 100, answered: 50 } });
    expect(t).toMatchObject({ status: "reachable", theoryNeeded: 8 });
    expect(ssceTarget({ ...base, targetGrade: "F9" })).toMatchObject({ status: "on-track", theoryNeeded: 0 });
  });

  it("gives the plain band before there is enough practice, with the term score as context", () => {
    const t = ssceTarget({ ...base, objective: null, answersToEstimate: 7, termScore: 62 });
    expect(t.status).toBe("no-evidence");
    expect(t.sentence).toContain("for example 65% on the objective paper and 65% of the theory marks");
    expect(t.reason).toContain("Answer 7 more objective questions");
    expect(t.reason).toContain("Your last school term score was 62%.");
  });

  it("falls back to the top band for an unknown grade", () => {
    expect(ssceTarget({ ...base, targetGrade: "Z1" }).grade).toBe("A1");
  });
});

describe("report line", () => {
  it("summarises the latest term, or nothing when empty", async () => {
    const { schoolResultsLine } = await import("./summary");
    const termResults = { terms: [term("a", "SS2", 1, { Physics: 60 }), term("b", "SS2", 2, { Physics: 66 })], updatedAt: "" };
    expect(schoolResultsLine({ termResults, scale: null })).toBe("SS2 Second term average 66%, up 6 points on the term before, from school report cards entered by the student.");
    expect(schoolResultsLine({ termResults: { terms: [], updatedAt: "" }, scale: null })).toBeNull();
  });
});
