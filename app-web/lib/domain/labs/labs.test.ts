import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadLabs } from "@/lib/content/labs-load";
import { isObservation, type MeasurementLab } from "@/lib/content/lab-schema";
import { carefulRows } from "@/tests/helpers/lab-student";
import { analysisMarks, analysisReferences, checkAnalysisItem, MAX_ANALYSIS_TRIES } from "./analysis";
import { markConclusions } from "./conclusion";
import { leastSquares, niceTicks, withinTolerance } from "./fit";
import { finishProblem, markLab } from "./finish";
import { checkReadings, cleanRows } from "./readings";
import { emptyLabState, finishLab, labPercent, startLab, withAnalysis, withPrediction, withReadings } from "./state";

const labs = loadLabs(path.join(process.cwd(), "content")).labs;
const lab = (slug: string): MeasurementLab => labs.find((l) => l.id.endsWith(`.lab.${slug}`)) as MeasurementLab;
const SEEDS = [1, 7, 1234, 98765, 2_000_000_001];

describe("a careful student's readings pass, for any seed", () => {
  for (const slug of labs.filter((l) => !isObservation(l)).map((l) => l.id.split(".").pop()!)) {
    it(slug, () => {
      for (const seed of SEEDS) {
        const check = checkReadings(lab(slug), seed, carefulRows(lab(slug), seed));
        expect(check.problems, `seed ${seed}`).toEqual([]);
        expect(check.complete, `seed ${seed}`).toBe(true);
        expect(check.ok).toBe(check.total);
      }
    });
  }
});

describe("readings that are wrong are caught, with a reason and no number given away", () => {
  it("pendulum: a made-up time, a slip in T, and bunched lengths", () => {
    const rows = carefulRows(lab("simple-pendulum"), 7);
    rows[1] = { ...rows[1], time: (rows[1].time ?? 0) + 3 };
    rows[2] = { ...rows[2], period: (rows[2].period ?? 0) + 0.05 };
    const check = checkReadings(lab("simple-pendulum"), 7, rows);
    expect(check.rows[1].cells.time).toMatchObject({ ok: false });
    expect(check.rows[1].cells.time.reason).toMatch(/Too long/);
    expect(check.rows[2].cells.period.reason).toMatch(/t ÷ 20/);
    expect(check.complete).toBe(false);

    const bunched = carefulRows(lab("simple-pendulum"), 7).map((r, i) => ({ ...r, length: 0.5 + i * 0.01 }));
    expect(checkReadings(lab("simple-pendulum"), 7, bunched).problems.join(" ")).toMatch(/bunched/);
  });

  it("circuit: a p.d. that does not go with its current", () => {
    const rows = carefulRows(lab("ohms-law"), 7);
    rows[0] = { ...rows[0], pd: 2.95 };
    const check = checkReadings(lab("ohms-law"), 7, rows);
    expect(check.rows[0].cells.pd.ok).toBe(false);
    expect(check.rows[0].cells.pd.reason).not.toMatch(/\d/);
  });

  it("titration: an overshot accurate run, a wrong subtraction, titres that do not agree", () => {
    const rows = carefulRows(lab("acid-base-titration"), 7);
    rows[1] = { ...rows[1], final: (rows[1].final ?? 0) + 1, titre: (rows[1].titre ?? 0) + 1 };
    rows[2] = { ...rows[2], titre: (rows[2].titre ?? 0) + 0.1 };
    const check = checkReadings(lab("acid-base-titration"), 7, rows);
    expect(check.rows[1].cells.final.reason).toMatch(/past the end point/);
    expect(check.rows[2].cells.titre.ok).toBe(false);
    expect(check.rows[0].ok).toBe(true);
  });

  it("asks for enough rows, and the rough run first", () => {
    const rows = carefulRows(lab("acid-base-titration"), 7);
    const check = checkReadings(lab("acid-base-titration"), 7, [{ final: null, initial: null, titre: null }, rows[1]]);
    expect(check.problems.join(" ")).toMatch(/at least 3 runs/);
    expect(check.problems.join(" ")).toMatch(/rough run in the first row/);
  });

  it("cleans what the browser sends", () => {
    const rows = cleanRows([{ length: 0.5, time: "12", evil: 1 }, null, ...Array(20).fill({})], lab("simple-pendulum"));
    expect(rows).toHaveLength(8);
    expect(rows[0]).toEqual({ length: 0.5, time: null, period: null, periodSquared: null });
    expect(cleanRows("nope", lab("simple-pendulum"))).toEqual([]);
  });
});

describe("plot and analysis", () => {
  it("fits a straight line and picks readable ticks", () => {
    const fit = leastSquares([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }])!;
    expect(fit.gradient).toBeCloseTo(2, 9);
    expect(fit.intercept).toBeCloseTo(1, 9);
    expect(fit.r2).toBeCloseTo(1, 9);
    expect(leastSquares([{ x: 1, y: 1 }, { x: 1, y: 2 }])).toBeNull();
    expect(niceTicks(0.3, 1.05)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1, 1.2]);
  });

  it("checks tolerance by percent or absolute amount", () => {
    expect(withinTolerance(10.4, 10, { percent: 5 })).toBe(true);
    expect(withinTolerance(10.6, 10, { percent: 5 })).toBe(false);
    expect(withinTolerance(0.1, 0, { absolute: 0.15 })).toBe(true);
  });

  it("checks the pendulum's gradient against the student's own line and g against the accepted value", () => {
    const pendulum = lab("simple-pendulum");
    const rows = carefulRows(pendulum, 1234);
    const refs = analysisReferences(pendulum, 1234, rows);
    expect(refs.values.gradient?.basis).toBe("your-readings");
    expect(refs.values.gradient?.value).toBeCloseTo(4.04, 1);
    expect(Math.abs(refs.values.intercept?.value ?? 9)).toBeLessThan(0.15);
    expect(refs.values.gravity).toEqual({ value: 9.78, basis: "accepted" });

    const item = (id: string) => pendulum.analysis.find((a) => a.id === id)!;
    const good = checkAnalysisItem(item("gravity"), 9.7, refs.values.gravity, 0, refs.ownResult);
    expect(good).toMatchObject({ ok: true, tries: 1, reference: { value: 9.78 } });
    const first = checkAnalysisItem(item("gradient"), 5, refs.values.gradient, 0, refs.ownResult);
    expect(first).toMatchObject({ ok: false, tries: 1 });
    expect(first.reference).toBeUndefined();
    expect(first.reason).toMatch(/too high/);
    const second = checkAnalysisItem(item("gradient"), 5, refs.values.gradient, 1, refs.ownResult);
    expect(second.tries).toBe(MAX_ANALYSIS_TRIES);
    expect(second.reference?.basis).toBe("your-readings");
  });

  it("checks the titration's mean titre and concentration", () => {
    const titration = lab("acid-base-titration");
    const rows = carefulRows(titration, 7);
    const refs = analysisReferences(titration, 7, rows);
    expect(refs.values.meanTitre?.value).toBeGreaterThan(19);
    expect(refs.ownResult).toBeCloseTo(refs.values.concentration!.value, 2);
  });

  it("gives a mark per value, half on the second try", () => {
    const items = lab("simple-pendulum").analysis;
    expect(analysisMarks({ gradient: { ok: true, tries: 1 }, intercept: { ok: true, tries: 2 }, gravity: { ok: false, tries: 2 } }, items)).toEqual({ earned: 1.5, outOf: 3 });
  });
});

describe("conclusions and the whole experiment", () => {
  const pendulum = lab("simple-pendulum");

  it("marks multiple choice by key and written answers by ticked guide points", () => {
    const marks = markConclusions(pendulum.conclusion, {
      c1: { answer: "b" },
      c2: { answer: "Timing twenty swings shares the reaction error.", awarded: [0, 1, 1, 9] },
      c3: { answer: "short" , awarded: [0] },
    });
    expect(marks).toEqual([
      { id: "c1", marks: 1, outOf: 1 },
      { id: "c2", marks: 2, outOf: 4 },
      { id: "c3", marks: 0, outOf: 3 },
      { id: "c4", marks: 0, outOf: 2 },
    ]);
  });

  it("weights readings, analysis and conclusion, and needs the table finished first", () => {
    expect(labPercent({ readings: { ok: 10, total: 10 }, analysis: { earned: 3, outOf: 3 }, conclusion: { marks: 10, outOf: 10 } })).toBe(100);
    expect(labPercent({ readings: { ok: 10, total: 10 }, analysis: { earned: 0, outOf: 3 }, conclusion: { marks: 5, outOf: 10 } })).toBe(55);

    let state = startLab(emptyLabState(), pendulum.id, 7, "2026-12-21T09:00:00.000Z");
    expect(startLab(state, pendulum.id, 8, "later").active[pendulum.id].seed).toBe(7);
    expect(finishProblem(state.active[pendulum.id])).toMatch(/prediction/);
    state = withPrediction(state, pendulum.id, "a", false);
    state = withPrediction(state, pendulum.id, "b", true);
    expect(state.active[pendulum.id].prediction).toEqual({ optionId: "a", correct: false });
    state = withReadings(state, pendulum.id, carefulRows(pendulum, 7), { ok: 24, total: 24, complete: true });
    state = withAnalysis(state, pendulum.id, "gravity", { value: 9.8, ok: true, tries: 1 });
    expect(finishProblem(state.active[pendulum.id])).toBeNull();

    const result = markLab(pendulum, state.active[pendulum.id], { c1: { answer: "b" } }, "self", "2026-12-21T09:30:00.000Z");
    expect(result.attempt).toMatchObject({ predictionCorrect: false, readings: { ok: 24, total: 24 }, analysis: { earned: 1, outOf: 3 }, conclusion: { marks: 1, outOf: 10 } });
    expect(result.attempt.percent).toBe(53);
    expect(result.passed).toBe(false);

    const done = finishLab(state, result.attempt);
    expect(done.active[pendulum.id]).toBeUndefined();
    expect(done.attempts[0].labId).toBe(pendulum.id);
  });
});
