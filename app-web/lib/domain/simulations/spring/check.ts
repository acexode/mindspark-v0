import { BLANK, derivedCheck, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { load, pointer, type SpringBench } from "./model";

/** A pointer read to a millimetre with the eye nearly level, cm. */
export const READING_TOLERANCE = 0.25;

/** The student's own reading with no load, which every extension is measured from. */
export function zeroReading(rows: readonly LabRow[]): number | null {
  const row = rows.find((r) => valueOf(r, "mass") === 0);
  return row ? valueOf(row, "reading") : null;
}

/** One row: mass (g), load (N), pointer reading (cm), extension (cm). */
export function checkSpringRow(bench: SpringBench, seed: number, masses: readonly number[], row: LabRow, rows: readonly LabRow[], decimals: ColumnDecimals): Record<string, CellCheck> {
  const mass = valueOf(row, "mass");
  const reading = valueOf(row, "reading");
  const massCheck: CellCheck = mass === null ? BLANK : masses.includes(mass) ? OK : { ok: false, reason: "The slotted masses on this bench cannot make that total." };

  let readingCheck: CellCheck = OK;
  if (reading === null) readingCheck = BLANK;
  else if (!placesOk(reading, decimals.reading ?? 1)) readingCheck = { ok: false, reason: placesReason(decimals.reading ?? 1) };
  else if (mass !== null && massCheck.ok && Math.abs(reading - pointer(mass, bench, seed)) > READING_TOLERANCE) {
    readingCheck = { ok: false, reason: "The pointer does not stand there with this load on a fresh spring. Bring your eye level with the pointer and read it again." };
  }

  const zero = zeroReading(rows);
  return {
    mass: massCheck,
    load: derivedCheck(valueOf(row, "load"), mass === null ? null : load(mass, bench), decimals.load ?? 2, `load = mass in kg × ${bench.gravity}`),
    reading: readingCheck,
    extension: zero === null ? { ok: false, reason: "Take a reading with no load first. Every extension is measured from it." } : derivedCheck(valueOf(row, "extension"), reading === null ? null : reading - zero, decimals.extension ?? 1, "extension = reading − reading with no load"),
  };
}

export function springTableProblems(rows: readonly LabRow[]): string[] {
  const masses = rows.map((r) => valueOf(r, "mass")).filter((v): v is number => v !== null);
  const problems: string[] = [];
  if (masses.length > 0 && !masses.includes(0)) problems.push("You need the reading with no load on the hanger, to measure every extension from.");
  if (new Set(masses).size < masses.length) problems.push("Two rows have the same mass. Use a different load for each row.");
  return problems;
}
