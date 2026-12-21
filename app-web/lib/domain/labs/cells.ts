import type { CellCheck, LabRow } from "./types";

/** Decimal places per column id, from the experiment's table. */
export type ColumnDecimals = Readonly<Record<string, number>>;

export const BLANK: CellCheck = { ok: false, reason: "Fill this in." };
export const OK: CellCheck = { ok: true };

export function valueOf(row: LabRow, column: string): number | null {
  const v = row[column];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * A column the student works out from others (T = t ÷ 20, T², titre = final − initial), checked against their own
 * numbers, so a slip in one reading is not punished twice. Allowed: half of the last decimal place written, plus a
 * hair for a rounding carried from an earlier column.
 */
export function derivedCheck(given: number | null, expected: number | null, decimals: number, how: string): CellCheck {
  if (given === null) return BLANK;
  if (expected === null) return { ok: false, reason: "Fill in the readings this comes from first." };
  const allowed = Math.max(0.51 * 10 ** -decimals, Math.abs(expected) * 0.003);
  return Math.abs(given - expected) <= allowed ? OK : { ok: false, reason: `Check the working: ${how}.` };
}

/** Whether a reading is written to the table's decimal places (2.4 where 2.40 is asked is accepted; 2.413 is not). */
export function placesOk(value: number, decimals: number): boolean {
  return Math.abs(value * 10 ** decimals - Math.round(value * 10 ** decimals)) < 1e-6;
}

export function placesReason(decimals: number): string {
  return decimals === 0 ? "Write this as a whole number." : `Write this to ${decimals} decimal place${decimals === 1 ? "" : "s"}.`;
}

/** A number in plain words for a reason line: fixed places, a proper minus sign. */
export function show(value: number, decimals: number): string {
  return value.toFixed(decimals).replace("-", "−");
}
