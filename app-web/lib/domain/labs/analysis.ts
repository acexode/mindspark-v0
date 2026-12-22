import type { Lab, LabAnalysisItem } from "@/lib/content/lab-schema";
import { equivalentResistance } from "@/lib/domain/simulations/dc-circuit/model";
import { gravityFromGradient } from "@/lib/domain/simulations/pendulum/model";
import { accurateTitres, CONCORDANT_SPREAD } from "@/lib/domain/simulations/titration/check";
import { acidConcentrationFromTitre, concordantTitres, mean } from "@/lib/domain/simulations/titration/model";
import { show } from "./cells";
import { benchFor } from "./engines";
import { leastSquares, pointsFrom, withinTolerance } from "./fit";
import type { AnalysisCheck, AnalysisReference, LabRow } from "./types";

/** Tries per value: a second go after the hint earns half. */
export const MAX_ANALYSIS_TRIES = 2;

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
export function analysisReferences(lab: Lab, seed: number, rows: readonly LabRow[]): References {
  const bench = benchFor(lab.setup, seed);
  const own = (value: number | null | undefined): AnalysisReference | null =>
    value === null || value === undefined || !Number.isFinite(value) ? null : { value, basis: "your-readings" };
  const accepted = (value: number): AnalysisReference => ({ value, basis: "accepted" });

  switch (bench.engine) {
    case "pendulum": {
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
    const reason = reference.basis === "accepted" ? `Within ${toleranceWords(item)} of the accepted value.` : "This agrees with a fair line through your own points.";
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
