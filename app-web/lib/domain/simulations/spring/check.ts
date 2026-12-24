import { BLANK, derivedCheck, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { load, pointer, pointerUnloading, type SpringBench } from "./model";

/** A pointer read to a millimetre with the eye nearly level, cm. */
export const READING_TOLERANCE = 0.25;

/** The student's own reading with no load, which every extension is measured from. */
export function zeroReading(rows: readonly LabRow[]): number | null {
  return zeroOf(rows, "reading");
}

function zeroOf(rows: readonly LabRow[], column: string): number | null {
  const row = rows.find((r) => valueOf(r, "mass") === 0);
  return row ? valueOf(row, column) : null;
}

/** A pointer reading, against where the pointer really stood. */
function checkReading(value: number | null, expected: number | null, places: number, wrong: string): CellCheck {
  if (value === null) return BLANK;
  if (!placesOk(value, places)) return { ok: false, reason: placesReason(places) };
  return expected !== null && Math.abs(value - expected) > READING_TOLERANCE ? { ok: false, reason: wrong } : OK;
}

/** One row: mass (g), load (N), pointer reading (cm), extension (cm); with `unload`, a second reading coming down and the mean of the two. */
export function checkSpringRow(bench: SpringBench, seed: number, masses: readonly number[], row: LabRow, rows: readonly LabRow[], decimals: ColumnDecimals, unload = false): Record<string, CellCheck> {
  const mass = valueOf(row, "mass");
  const reading = valueOf(row, "reading");
  const massCheck: CellCheck = mass === null ? BLANK : masses.includes(mass) ? OK : { ok: false, reason: "The slotted masses on this bench cannot make that total." };

  const known = mass !== null && massCheck.ok;
  const readingCheck = checkReading(reading, known ? pointer(mass, bench, seed) : null, decimals.reading ?? 1, "The pointer does not stand there with this load on a fresh spring. Bring your eye level with the pointer and read it again.");
  const common = {
    mass: massCheck,
    load: derivedCheck(valueOf(row, "load"), mass === null ? null : load(mass, bench), decimals.load ?? 2, `load = mass in kg × ${bench.gravity}`),
    reading: readingCheck,
  };

  if (unload) {
    const back = valueOf(row, "unloading");
    const mean = valueOf(row, "mean");
    const zeroMean = zeroOf(rows, "mean");
    return {
      ...common,
      unloading: checkReading(back, known ? pointerUnloading(mass, bench, seed) : null, decimals.unloading ?? 1, "The pointer did not come back to there. Bring your eye level with it, and read it again with this load as you take the masses off."),
      mean: derivedCheck(mean, reading === null || back === null ? null : (reading + back) / 2, decimals.mean ?? 2, "mean = (loading + unloading) ÷ 2"),
      extension: zeroMean === null ? { ok: false, reason: "Finish the row for no load first. Every extension is measured from its mean." } : derivedCheck(valueOf(row, "extension"), mean === null ? null : mean - zeroMean, decimals.extension ?? 2, "extension = mean − mean with no load"),
    };
  }

  const zero = zeroReading(rows);
  return {
    ...common,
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
