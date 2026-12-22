import { BLANK, derivedCheck, OK, placesOk, placesReason, show, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { trueTime, type PendulumBench } from "./model";

/**
 * How far a timed reading may sit from the true time and still be a fair reading: four standard deviations of the
 * stopwatch error plus 1% for a length read off a metre rule. With 20 oscillations of a 1.6 s pendulum that is
 * about 0.7 s: a real student's spread, but not a number made up.
 */
export function timeTolerance(lengthM: number, bench: PendulumBench): number {
  return 4 * bench.reactionSd + 0.01 * trueTime(lengthM, bench);
}

function checkTime(time: number | null, lengthM: number | null, bench: PendulumBench): CellCheck {
  if (time === null) return BLANK;
  if (lengthM === null) return OK;
  const expected = trueTime(lengthM, bench);
  if (Math.abs(time - expected) <= timeTolerance(lengthM, bench)) return OK;
  const n = bench.oscillations;
  return {
    ok: false,
    reason: time < expected
      ? `Too short for ${n} oscillations at this length. Time it again, and count every full swing there and back.`
      : `Too long for ${n} oscillations at this length. Time it again, and stop the watch on the ${n}th return.`,
  };
}

/** One row when the bob is what changes: m (g), t for the bench's oscillations (s), T = t ÷ n (s). */
export function checkBobRow(bench: PendulumBench, lengthM: number, bobs: readonly number[], row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const mass = valueOf(row, "mass");
  const time = valueOf(row, "time");
  return {
    mass: mass === null ? BLANK : bobs.includes(mass) ? OK : { ok: false, reason: "There is no bob of that mass on the bench. Read the number on the bob." },
    time: checkTime(time, lengthM, bench),
    period: derivedCheck(valueOf(row, "period"), time === null ? null : time / bench.oscillations, decimals.period ?? 3, `T = t ÷ ${bench.oscillations}`),
  };
}

export function bobTableProblems(rows: readonly LabRow[]): string[] {
  const masses = rows.map((r) => valueOf(r, "mass")).filter((v): v is number => v !== null);
  return new Set(masses).size < 4 ? ["Use at least four different bobs, so you can see whether the mass makes a difference."] : [];
}

/** One row: l (m), t for the bench's oscillations (s), T = t ÷ n (s), T² (s²). */
export function checkPendulumRow(bench: PendulumBench, range: RangeSetting, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const length = valueOf(row, "length");
  const time = valueOf(row, "time");
  const periodValue = valueOf(row, "period");
  const n = bench.oscillations;

  let lengthCheck: CellCheck = OK;
  if (length === null) lengthCheck = BLANK;
  else if (length < range.min - 1e-9 || length > range.max + 1e-9) lengthCheck = { ok: false, reason: `The thread on this bench runs from ${show(range.min, 2)} m to ${show(range.max, 2)} m.` };
  else if (!placesOk(length, decimals.length ?? 2)) lengthCheck = { ok: false, reason: placesReason(decimals.length ?? 2) };

  const timeCheck = checkTime(time, length !== null && lengthCheck.ok ? length : null, bench);

  return {
    length: lengthCheck,
    time: timeCheck,
    period: derivedCheck(periodValue, time === null ? null : time / n, decimals.period ?? 3, `T = t ÷ ${n}`),
    periodSquared: derivedCheck(valueOf(row, "periodSquared"), periodValue === null ? null : periodValue * periodValue, decimals.periodSquared ?? 3, "square your value of T"),
  };
}

/** Problems with the table as a whole: repeated lengths, or lengths bunched in one part of the range. */
export function pendulumTableProblems(rows: readonly LabRow[], range: RangeSetting): string[] {
  const lengths = rows.map((r) => valueOf(r, "length")).filter((v): v is number => v !== null);
  const problems: string[] = [];
  if (new Set(lengths.map((l) => l.toFixed(3))).size < lengths.length) problems.push("Two rows use the same length. Use a different length for each row.");
  if (lengths.length >= 2) {
    const spread = Math.max(...lengths) - Math.min(...lengths);
    if (spread < (range.max - range.min) * 0.4) {
      problems.push(`Your lengths are bunched together. Spread them across the thread, from about ${show(range.min + 0.1, 2)} m to ${show(range.max - 0.1, 2)} m, so the graph shows the trend.`);
    }
  }
  return problems;
}
