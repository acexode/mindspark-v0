import { BLANK, derivedCheck, OK, placesOk, placesReason, show, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { imageDistance, SHARP_DISC, type OpticsBench } from "./model";

/** How far a judged image distance may be from the true one, cm: twice the range that looks sharp, or 0.5 cm. */
export function imageTolerance(v: number, bench: Pick<OpticsBench, "aperture">): number {
  return Math.max(0.5, (2.2 * SHARP_DISC * v) / bench.aperture);
}

/** One row: u and v (cm), 1/u and 1/v (cm⁻¹), and the magnification v ÷ u. */
export function checkOpticsRow(bench: OpticsBench, range: RangeSetting, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const u = valueOf(row, "u");
  const v = valueOf(row, "v");

  let uCheck: CellCheck = OK;
  if (u === null) uCheck = BLANK;
  else if (u < range.min - 1e-9 || u > range.max + 1e-9) uCheck = { ok: false, reason: `On this bench u runs from ${show(range.min, 1)} cm to ${show(range.max, 1)} cm.` };
  else if (!placesOk(u, decimals.u ?? 1)) uCheck = { ok: false, reason: placesReason(decimals.u ?? 1) };

  let vCheck: CellCheck = OK;
  if (v === null) vCheck = BLANK;
  else if (!placesOk(v, decimals.v ?? 1)) vCheck = { ok: false, reason: placesReason(decimals.v ?? 1) };
  else if (u !== null && uCheck.ok) {
    const expected = imageDistance(u, bench.focal);
    if (expected !== null && Math.abs(v - expected) > imageTolerance(expected, bench)) {
      vCheck = { ok: false, reason: `The image is not at its sharpest with the screen there. Set u again, and move the screen ${v > expected ? "nearer" : "farther"} until the edges are crisp.` };
    }
  }
  return {
    u: uCheck,
    v: vCheck,
    inverseU: derivedCheck(valueOf(row, "inverseU"), u ? 1 / u : null, decimals.inverseU ?? 4, "1 ÷ u"),
    inverseV: derivedCheck(valueOf(row, "inverseV"), v ? 1 / v : null, decimals.inverseV ?? 4, "1 ÷ v"),
    magnification: derivedCheck(valueOf(row, "magnification"), u && v ? v / u : null, decimals.magnification ?? 2, "v ÷ u"),
  };
}

export function opticsTableProblems(rows: readonly LabRow[], range: RangeSetting): string[] {
  const us = rows.map((r) => valueOf(r, "u")).filter((x): x is number => x !== null);
  const problems: string[] = [];
  if (new Set(us).size < us.length) problems.push("Two rows use the same object distance. Use a different one for each row.");
  if (us.length >= 2 && Math.max(...us) - Math.min(...us) < (range.max - range.min) * 0.4) problems.push("Your object distances are bunched together. Spread them out, so the graph shows a clear line.");
  return problems;
}
