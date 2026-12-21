import type { Lab } from "@/lib/content/lab-schema";
import { checkCircuitRow, circuitTableProblems } from "@/lib/domain/simulations/dc-circuit/check";
import { checkPendulumRow, pendulumTableProblems } from "@/lib/domain/simulations/pendulum/check";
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
export function cleanRows(raw: unknown, lab: Lab): LabRow[] {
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

function checkRow(lab: Lab, seed: number, row: LabRow, index: number, decimals: ColumnDecimals): Record<string, CellCheck> {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      return checkPendulumRow(bench.bench, bench.length, row, decimals);
    case "dc-circuit":
      return checkCircuitRow(bench.bench, row, decimals);
    case "titration":
      return checkTitrationRow(bench.bench, row, index, decimals);
  }
}

function tableProblems(lab: Lab, seed: number, rows: readonly LabRow[]): string[] {
  const bench = benchFor(lab.setup, seed);
  switch (bench.engine) {
    case "pendulum":
      return pendulumTableProblems(rows, bench.length);
    case "dc-circuit":
      return circuitTableProblems(rows, bench.bench);
    case "titration":
      return titrationTableProblems(rows);
  }
}

/**
 * Checks every filled row against the bench's model for this seed, with realistic tolerance, and the table as a
 * whole. A blank row is skipped (titration rows keep their place: row 0 is always the rough run).
 */
export function checkReadings(lab: Lab, seed: number, rows: readonly LabRow[]): ReadingsCheck {
  const decimals: ColumnDecimals = Object.fromEntries(lab.table.columns.map((c) => [c.id, c.decimals]));
  const used = rows.filter((r) => !isBlankRow(r));
  const checks: RowCheck[] = rows.map((row, index) => {
    if (isBlankRow(row)) return { cells: {}, ok: true };
    const cells = checkRow(lab, seed, row, index, decimals);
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
