import { BLANK, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { circuitState, equivalentResistance, type CircuitBench } from "./model";

/** The smallest and largest current the rheostat allows, amperes. */
export function currentRange(bench: CircuitBench): { min: number; max: number } {
  return { min: circuitState(bench, bench.rheostatMax).current, max: circuitState(bench, 0).current };
}

/**
 * How far a p.d. reading may sit from I × R and still be a fair pair of readings: two voltmeter divisions, plus 3%
 * for the ammeter's own reading. The rheostat setting is not recorded, so the pair is checked against each other.
 */
export function pdTolerance(expected: number, bench: CircuitBench): number {
  return 2 * bench.voltmeter.step + 0.03 * expected;
}

/** One row: current I (A) on the ammeter, p.d. V (V) on the voltmeter. */
export function checkCircuitRow(bench: CircuitBench, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const current = valueOf(row, "current");
  const pd = valueOf(row, "pd");
  const range = currentRange(bench);
  const slack = 2 * bench.ammeter.step;

  let currentCheck: CellCheck = OK;
  if (current === null) currentCheck = BLANK;
  else if (current <= 0) currentCheck = { ok: false, reason: "With the key closed the ammeter reads more than zero." };
  else if (!placesOk(current, decimals.current ?? 2)) currentCheck = { ok: false, reason: placesReason(decimals.current ?? 2) };
  else if (current < range.min - slack || current > range.max + slack) {
    currentCheck = { ok: false, reason: "This circuit cannot give that current at any rheostat setting. Read the ammeter again." };
  }

  let pdCheck: CellCheck = OK;
  if (pd === null) pdCheck = BLANK;
  else if (!placesOk(pd, decimals.pd ?? 2)) pdCheck = { ok: false, reason: placesReason(decimals.pd ?? 2) };
  else if (current !== null && currentCheck.ok) {
    const expected = current * equivalentResistance(bench.arrangement, bench.resistors);
    if (Math.abs(pd - expected) > pdTolerance(expected, bench)) {
      pdCheck = { ok: false, reason: "This p.d. does not go with the current beside it. Read both meters at the same rheostat setting." };
    }
  }
  return { current: currentCheck, pd: pdCheck };
}

/** Repeated readings add nothing to the graph. */
export function circuitTableProblems(rows: readonly LabRow[], bench: CircuitBench): string[] {
  const currents = rows.map((r) => valueOf(r, "current")).filter((v): v is number => v !== null);
  const problems: string[] = [];
  if (new Set(currents.map((c) => c.toFixed(3))).size < currents.length) problems.push("Two rows have the same current. Move the rheostat between readings.");
  const range = currentRange(bench);
  if (currents.length >= 2 && Math.max(...currents) - Math.min(...currents) < (range.max - range.min) * 0.4) {
    problems.push("Your currents are bunched together. Use the whole rheostat, from one end to the other, so the graph shows the trend.");
  }
  return problems;
}
