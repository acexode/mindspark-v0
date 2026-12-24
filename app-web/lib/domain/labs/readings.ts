import type { MeasurementLab } from "@/lib/content/lab-schema";
import { calorimetryTableProblems, checkCalorimetryRow } from "@/lib/domain/simulations/calorimetry/check";
import { checkCircuitRow, circuitTableProblems } from "@/lib/domain/simulations/dc-circuit/check";
import { bridgeTableProblems, checkBridgeRow } from "@/lib/domain/simulations/metre-bridge/check";
import { checkMomentsRow, momentsTableProblems } from "@/lib/domain/simulations/moments/check";
import { checkOpticsRow, opticsTableProblems } from "@/lib/domain/simulations/optics/check";
import { checkOsmosisRow, osmosisTableProblems } from "@/lib/domain/simulations/osmosis/check";
import { bobTableProblems, checkBobRow, checkPendulumRow, pendulumTableProblems } from "@/lib/domain/simulations/pendulum/check";
import { checkRateRow, rateTableProblems } from "@/lib/domain/simulations/reaction-rate/check";
import { checkSpringRow, springTableProblems } from "@/lib/domain/simulations/spring/check";
import { checkTitrationRow, titrationTableProblems } from "@/lib/domain/simulations/titration/check";
import type { ColumnDecimals } from "./cells";
import { benchFor } from "./engines";
import type { CellCheck, LabRow, ReadingsCheck, RowCheck } from "./types";

/** Largest value a cell may hold; anything bigger is not a reading. */
const MAX_CELL = 1_000_000;

/**
 * The results table as the browser sent it, made safe: only the experiment's columns, finite numbers or null, at
 * most the table's rows. Anything else is dropped rather than refused, so a half-filled table still checks.
 */
export function cleanRows(raw: unknown, lab: MeasurementLab): LabRow[] {
  if (!Array.isArray(raw)) return [];
  const columns = lab.table.columns.map((c) => c.id);
  return raw.slice(0, lab.table.rows.max).map((entry) => {
    const source = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    const row: LabRow = {};
    for (const id of columns) {
      const v = source[id];
      row[id] = typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= MAX_CELL ? v : null;
    }
    return row;
  });
}

export function isBlankRow(row: LabRow): boolean {
  return Object.values(row).every((v) => v === null || v === undefined);
}

function checkRow(lab: MeasurementLab, seed: number, row: LabRow, index: number, rows: readonly LabRow[], decimals: ColumnDecimals): Record<string, CellCheck> {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      return bench.bobs ? checkBobRow(bench.bench, bench.length.start, bench.bobs, row, decimals) : checkPendulumRow(bench.bench, bench.length, row, decimals);
    case "dc-circuit":
      return checkCircuitRow(bench.bench, row, decimals);
    case "titration":
      return checkTitrationRow(bench.bench, row, index, decimals);
    case "spring":
      return checkSpringRow(bench.bench, seed, Array.from({ length: bench.slots + 1 }, (_, i) => i * bench.slot), row, rows, decimals, bench.unload);
    case "optics":
      return checkOpticsRow(bench.bench, bench.objectDistance, row, decimals);
    case "osmosis":
      return checkOsmosisRow(bench.bench, seed, row, decimals);
    case "metre-bridge":
      return checkBridgeRow(bench.bench, seed, row, decimals);
    case "moments":
      return checkMomentsRow(bench.bench, seed, row, decimals);
    case "calorimetry":
      return checkCalorimetryRow(bench.bench, seed, row, decimals);
    case "reaction-rate":
      return checkRateRow(bench.bench, seed, row, decimals);
  }
}

function tableProblems(lab: MeasurementLab, seed: number, rows: readonly LabRow[]): string[] {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      return bench.bobs ? bobTableProblems(rows) : pendulumTableProblems(rows, bench.length);
    case "dc-circuit":
      return circuitTableProblems(rows, bench.bench);
    case "titration":
      return titrationTableProblems(rows);
    case "spring":
      return springTableProblems(rows);
    case "optics":
      return opticsTableProblems(rows, bench.objectDistance);
    case "osmosis":
      return osmosisTableProblems(rows);
    case "metre-bridge":
      return bridgeTableProblems(rows);
    case "moments":
      return momentsTableProblems(rows);
    case "calorimetry":
      return calorimetryTableProblems(rows);
    case "reaction-rate":
      return rateTableProblems(rows);
  }
}

/**
 * Checks every filled row against the bench's model for this seed, with realistic tolerance, and the table as a
 * whole. A blank row is skipped (titration rows keep their place: row 0 is always the rough run).
 */
export function checkReadings(lab: MeasurementLab, seed: number, rows: readonly LabRow[]): ReadingsCheck {
  const decimals: ColumnDecimals = Object.fromEntries(lab.table.columns.map((c) => [c.id, c.decimals]));
  const used = rows.filter((r) => !isBlankRow(r));
  const checks: RowCheck[] = rows.map((row, index) => {
    if (isBlankRow(row)) return { cells: {}, ok: true };
    const cells = checkRow(lab, seed, row, index, rows, decimals);
    return { cells, ok: Object.values(cells).every((c) => c.ok) };
  });

  const problems: string[] = [];
  const min = lab.table.rows.min;
  if (used.length < min) problems.push(`Record at least ${min} ${lab.setup.engine === "titration" ? "runs" : "readings"}; you have ${used.length}.`);
  if (lab.table.rows.labels && isBlankRow(rows[0] ?? {})) problems.push(`Start with the ${lab.table.rows.labels[0].toLowerCase()} run in the first row.`);
  problems.push(...tableProblems(lab, seed, used));

  const cells = checks.flatMap((c) => Object.values(c.cells));
  const ok = cells.filter((c) => c.ok).length;
  return { rows: checks, problems, ok, total: cells.length, complete: problems.length === 0 && checks.every((c) => c.ok) && used.length >= min };
}
