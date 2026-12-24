import path from "node:path";
import { describe, expect, it } from "vitest";
import { isObservation, type MeasurementLab } from "@/lib/content/lab-schema";
import { loadLabs } from "@/lib/content/labs-load";
import { crossGone, rateOf } from "@/lib/domain/simulations/reaction-rate/model";
import { roundTo } from "@/lib/domain/simulations/random";
import { carefulRows } from "@/tests/helpers/lab-student";
import { analysisReferences } from "./analysis";
import { specFor, benchFor } from "./engines";
import { leastSquares, pointsFrom, withinTolerance } from "./fit";
import { checkReadings } from "./readings";

/**
 * The promise a practical makes: read carefully, plot, and the result comes out within the tolerance it is marked by.
 * Checked over many attempts, because every attempt has its own bench.
 */
const labs = loadLabs(path.join(process.cwd(), "content")).labs.filter((l): l is MeasurementLab => !isObservation(l));
const SEEDS = Array.from({ length: 400 }, (_, i) => i * 7919 + 3);

/** The unlabelled solution, timed on the bench and read off the student's own line. */
function solutionZ(lab: MeasurementLab, seed: number, rows: ReturnType<typeof carefulRows>): number {
  const bench = benchFor(lab.setup, seed);
  if (bench.engine !== "reaction-rate") throw new Error("not a rate experiment");
  const line = leastSquares(pointsFrom(rows, "concentration", "rate"))!;
  const seconds = roundTo(crossGone(bench.bench.unknown, bench.bench, seed) + 0.5, 1);
  return (rateOf(seconds) - line.intercept) / line.gradient;
}

describe("a careful student reaches the accepted value, for 400 different benches", () => {
  for (const lab of labs) {
    it(lab.title, () => {
      const id = specFor(lab.setup).result;
      const { tolerance, decimals } = lab.analysis.find((a) => a.id === id)!;
      for (const seed of SEEDS) {
        const rows = carefulRows(lab, seed);
        const readings = checkReadings(lab, seed, rows);
        expect(readings.complete, `seed ${seed}: ${JSON.stringify(readings.rows.flatMap((r) => Object.values(r.cells)).find((c) => !c.ok))}`).toBe(true);
        const refs = analysisReferences(lab, seed, rows);
        const own = lab.setup.engine === "reaction-rate" ? solutionZ(lab, seed, rows) : refs.ownResult!;
        const accepted = refs.values[id]!.value;
        expect(withinTolerance(roundTo(own, decimals), accepted, tolerance), `seed ${seed}: got ${own}, accepted ${accepted}`).toBe(true);
      }
    });
  }
});
