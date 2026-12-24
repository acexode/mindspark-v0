import type { LabAnalysisItem, MeasurementLab } from "@/lib/content/lab-schema";
import { coolingLine, heatGained, specificHeat } from "@/lib/domain/simulations/calorimetry/model";
import { equivalentResistance } from "@/lib/domain/simulations/dc-circuit/model";
import { unknownFromGradient } from "@/lib/domain/simulations/metre-bridge/model";
import { massFromGradient } from "@/lib/domain/simulations/moments/model";
import { focalFromIntercept } from "@/lib/domain/simulations/optics/model";
import { readAt, zeroCrossing } from "@/lib/domain/simulations/osmosis/model";
import { gravityFromGradient, gravityFromPeriod } from "@/lib/domain/simulations/pendulum/model";
import { accurateTitres, CONCORDANT_SPREAD } from "@/lib/domain/simulations/titration/check";
import { acidConcentrationFromTitre, concordantTitres, mean } from "@/lib/domain/simulations/titration/model";
import { show } from "./cells";
import { benchFor } from "./engines";
import { leastSquares, pointsFrom, withinTolerance } from "./fit";
import { MAX_ANALYSIS_TRIES } from "./tries";
import type { AnalysisCheck, AnalysisReference, LabRow } from "./types";

export { MAX_ANALYSIS_TRIES };

export interface References {
  /** What each analysis value is checked against: the student's own readings, or the accepted value. */
  values: Record<string, AnalysisReference | null>;
  /** For the result: what the student's own (checked) work gives, to say whether a miss is the readings or the sum. */
  ownResult: number | null;
}

/**
 * What the student's numbers are checked against. Gradient, intercept and mean titre come from their own readings
 * (a fair line through their points; the mean of their agreeing titres). The result (g, the resistance, the
 * concentration) is checked against the true value for this attempt's bench. Server only: it holds the answer.
 */
export function analysisReferences(lab: MeasurementLab, seed: number, rows: readonly LabRow[]): References {
  const bench = benchFor(lab.setup, seed);
  const own = (value: number | null | undefined): AnalysisReference | null =>
    value === null || value === undefined || !Number.isFinite(value) ? null : { value, basis: "your-readings" };
  const accepted = (value: number): AnalysisReference => ({ value, basis: "accepted" });

  switch (bench.engine) {
    case "pendulum": {
      if (bench.bobs) {
        const T = mean(rows.map((r) => r.period).filter((v): v is number => typeof v === "number"));
        return { values: { meanPeriod: own(T), gravity: accepted(bench.bench.gravity) }, ownResult: T ? gravityFromPeriod(bench.length.start, T) : null };
      }
      const fit = leastSquares(pointsFrom(rows, "length", "periodSquared"));
      return {
        values: { gradient: own(fit?.gradient), intercept: own(fit?.intercept), gravity: accepted(bench.bench.gravity) },
        ownResult: fit ? gravityFromGradient(fit.gradient) : null,
      };
    }
    case "dc-circuit": {
      const fit = leastSquares(pointsFrom(rows, "current", "pd"));
      return {
        values: { gradient: own(fit?.gradient), resistance: accepted(equivalentResistance(bench.bench.arrangement, bench.bench.resistors)) },
        ownResult: fit?.gradient ?? null,
      };
    }
    case "titration": {
      const agreeing = concordantTitres(accurateTitres(rows), CONCORDANT_SPREAD);
      const meanTitre = agreeing.length >= 2 ? mean(agreeing) : null;
      return {
        values: { meanTitre: own(meanTitre), concentration: accepted(bench.bench.acidConcentration) },
        ownResult: meanTitre === null ? null : acidConcentrationFromTitre(meanTitre, bench.bench),
      };
    }
    case "spring": {
      const limit = bench.bench.limit;
      // The line is drawn through the straight part only; points past the elastic limit leave it.
      const fit = leastSquares(pointsFrom(rows, "extension", "load").filter((p) => limit === null || p.y <= limit));
      return {
        values: { gradient: own(fit?.gradient), springConstant: accepted(bench.bench.k), elasticLimit: limit === null ? null : accepted(limit) },
        ownResult: fit ? fit.gradient * 100 : null,
      };
    }
    case "optics": {
      const fit = leastSquares(pointsFrom(rows, "inverseU", "inverseV"));
      return {
        values: { intercept: own(fit?.intercept), focalLength: accepted(bench.bench.focal) },
        ownResult: fit ? focalFromIntercept(fit.intercept) : null,
      };
    }
    case "osmosis": {
      const points = pointsFrom(rows, "concentration", "percent");
      return {
        values: { percentRead: own(readAt(points, bench.readAt)), isotonic: accepted(bench.bench.isotonic) },
        ownResult: zeroCrossing(points),
      };
    }
    case "metre-bridge": {
      const fit = leastSquares(pointsFrom(rows, "known", "ratio"));
      return {
        values: { gradient: own(fit?.gradient), resistance: accepted(bench.bench.unknown) },
        ownResult: fit ? unknownFromGradient(fit.gradient) : null,
      };
    }
    case "moments": {
      const fit = leastSquares(pointsFrom(rows, "inverseMass", "distance"));
      return {
        values: { gradient: own(fit?.gradient), objectMass: accepted(bench.bench.object) },
        ownResult: fit ? massFromGradient(fit.gradient, bench.bench.arm) : null,
      };
    }
    case "calorimetry": {
      const points = pointsFrom(rows, "time", "temperature");
      const corrected = coolingLine(points)?.intercept;
      const start = points.find((p) => p.x === 0)?.y;
      const known = corrected !== undefined && start !== undefined;
      return {
        values: { corrected: own(corrected), heatGained: own(known ? heatGained(corrected, start, bench.bench) : null), specificHeat: accepted(bench.bench.c) },
        ownResult: known ? specificHeat(corrected, start, bench.bench) : null,
      };
    }
    case "reaction-rate": {
      const fit = leastSquares(pointsFrom(rows, "concentration", "rate"));
      // The unlabelled solution is timed on the bench but not written in the table, so there is no value of their own to compare.
      return { values: { gradient: own(fit?.gradient), unknown: accepted(bench.bench.unknown) }, ownResult: null };
    }
  }
}

function toleranceWords(item: LabAnalysisItem): string {
  const { percent, absolute } = item.tolerance;
  if (percent !== undefined) return `${percent}%`;
  return `${show(absolute ?? 0, item.decimals)}${item.unit ? ` ${item.unit}` : ""}`;
}

/** Checks one value the student worked out. The reference is shown once the item is settled. */
export function checkAnalysisItem(
  item: LabAnalysisItem,
  value: number,
  reference: AnalysisReference | null,
  previousTries: number,
  ownResult: number | null,
): AnalysisCheck {
  const tries = previousTries + 1;
  if (!reference) {
    return { ok: false, tries: previousTries, value, reason: "Your results table is not complete yet, so there is nothing to check this against." };
  }
  const ok = withinTolerance(value, reference.value, item.tolerance);
  const settled = ok || tries >= MAX_ANALYSIS_TRIES;
  const withRef = settled ? { reference } : {};
  if (ok) {
    const reason = reference.basis === "accepted" ? `Within ${toleranceWords(item)} of the accepted value.` : "This agrees with your own points.";
    return { ok, tries, value, reason, ...withRef };
  }

  const direction = value > reference.value ? "high" : "low";
  let reason = `That is too ${direction}. ${item.hint}`;
  if (reference.basis === "accepted" && ownResult !== null && withinTolerance(value, ownResult, { percent: 2 })) {
    reason = `Your working follows from your readings, but the result is too ${direction}: more than ${toleranceWords(item)} from the accepted value. A reading may be off; look at the plot for a point away from the line.`;
  }
  return { ok, tries, value, reason, ...withRef };
}

/** Marks for the analysis: one per value, half for a value right on the second try. */
export function analysisMarks(results: Record<string, { ok: boolean; tries: number }>, items: readonly LabAnalysisItem[]): { earned: number; outOf: number } {
  let earned = 0;
  for (const item of items) {
    const r = results[item.id];
    if (r?.ok) earned += r.tries <= 1 ? 1 : 0.5;
  }
  return { earned, outOf: items.length };
}
