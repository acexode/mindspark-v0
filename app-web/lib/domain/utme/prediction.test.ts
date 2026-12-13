import { describe, expect, it } from "vitest";
import { recordEvidence } from "./evidence";
import { predict, questionsToTarget, type PredictionLine } from "./prediction";
import { currentPhase, setTargets } from "./targets";
import type { LineStats } from "./types";

const lines: PredictionLine[] = [
  { lineId: "utme.m.a", subjectId: "sec.m", title: "Algebra", weight: 30 },
  { lineId: "utme.m.b", subjectId: "sec.m", title: "Calculus", weight: 10 },
  { lineId: "utme.p.a", subjectId: "sec.p", title: "Motion", weight: 20 },
];

function answers(stats: LineStats, lineId: string, right: number, wrong: number, source: "m" | "d" | "p" = "d", date = "2027-01-10"): LineStats {
  let s = stats;
  for (let i = 0; i < right; i++) s = recordEvidence(s, lineId, true, date, source);
  for (let i = 0; i < wrong; i++) s = recordEvidence(s, lineId, false, date, source);
  return s;
}

describe("predict", () => {
  it("starts at the 40% prior with a wide range and says to take the diagnostic", () => {
    const p = predict(["sec.m"], lines, {}, "2027-01-10");
    expect(p.subjects[0].mid).toBe(40);
    expect(p.subjects[0].high - p.subjects[0].low).toBeGreaterThan(30);
    expect(p.reason).toMatch(/diagnostic/);
  });

  it("moves toward observed accuracy and narrows as evidence builds", () => {
    const few = predict(["sec.m"], lines, answers(answers({}, "utme.m.a", 8, 2), "utme.m.b", 8, 2), "2027-01-10").subjects[0];
    const many = predict(["sec.m"], lines, answers(answers({}, "utme.m.a", 32, 8), "utme.m.b", 32, 8), "2027-01-10").subjects[0];
    expect(few.mid).toBeGreaterThan(55);
    expect(many.mid).toBeGreaterThan(few.mid);
    expect(many.high - many.low).toBeLessThan(few.high - few.low);
  });

  it("weights a frequent line more than a rare one", () => {
    const strongOnFrequent = predict(["sec.m"], lines, answers(answers({}, "utme.m.a", 9, 1), "utme.m.b", 1, 9), "2027-01-10").subjects[0];
    const strongOnRare = predict(["sec.m"], lines, answers(answers({}, "utme.m.a", 1, 9), "utme.m.b", 9, 1), "2027-01-10").subjects[0];
    expect(strongOnFrequent.mid).toBeGreaterThan(strongOnRare.mid);
  });

  it("sums subjects into a total and names the weakest topic", () => {
    const stats = answers(answers({}, "utme.m.a", 2, 8), "utme.p.a", 8, 2);
    const p = predict(["sec.m", "sec.p"], lines, stats, "2027-01-10");
    expect(p.total.mid).toBe(p.subjects[0].mid + p.subjects[1].mid);
    expect(p.reason).toMatch(/Algebra/);
  });
});

describe("targets", () => {
  const pred = (subjectId: string, mid: number) => ({ subjectId, low: mid - 10, mid, high: mid + 10, evidence: 15 });

  it("gives the two strongest subjects the easy targets and adds up to at least 220", () => {
    const targets = setTargets([pred("eng", 45), pred("mat", 30), pred("phy", 28), pred("eco", 52)]);
    expect(targets.map((t) => [t.subjectId, t.band, t.target])).toEqual([
      ["eco", "easy", 72],
      ["eng", "easy", 68],
      ["mat", "hard", 42],
      ["phy", "hard", 42],
    ]);
    expect(targets.reduce((n, t) => n + t.target, 0)).toBeGreaterThanOrEqual(220);
  });

  it("stretches a subject that is already above its base target, up to 90", () => {
    const targets = setTargets([pred("a", 85), pred("b", 50), pred("c", 30), pred("d", 30)]);
    expect(targets[0].target).toBe(90);
  });

  it("moves from phase 1 to 2 to 3 as subjects reach their marks", () => {
    const targets = setTargets([pred("a", 50), pred("b", 48), pred("c", 20), pred("d", 20)]);
    expect(currentPhase([pred("a", 50), pred("b", 48), pred("c", 20), pred("d", 20)], targets)).toBe(1);
    expect(currentPhase([pred("a", 71), pred("b", 70), pred("c", 20), pred("d", 20)], targets)).toBe(2);
    expect(currentPhase([pred("a", 71), pred("b", 70), pred("c", 41), pred("d", 40)], targets)).toBe(3);
  });

  it("states the gap in exam questions", () => {
    expect(questionsToTarget(35, 42, 40)).toBe(3);
    expect(questionsToTarget(70, 68, 60)).toBe(0);
  });
});
