import { BLANK, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { readingTimes, thermometer, type CalorimetryBench } from "./model";

/** A thermometer read to half a division, °C. */
export const READING_TOLERANCE = 0.25;

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** One row: the clock, in minutes, and the thermometer. */
export function checkCalorimetryRow(bench: CalorimetryBench, seed: number, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const time = valueOf(row, "time");
  const temperature = valueOf(row, "temperature");
  const timeCheck: CellCheck = time === null ? BLANK : readingTimes(bench).some((t) => near(t, time)) ? OK : { ok: false, reason: "Readings were taken every half minute. Read the clock again." };

  let temperatureCheck: CellCheck = OK;
  if (temperature === null) temperatureCheck = BLANK;
  else if (!placesOk(temperature, decimals.temperature ?? 1)) temperatureCheck = { ok: false, reason: placesReason(decimals.temperature ?? 1) };
  else if (time !== null && timeCheck.ok && Math.abs(temperature - thermometer(time, bench, seed)) > READING_TOLERANCE) {
    temperatureCheck = { ok: false, reason: "The thermometer did not show that at this time. Do the mixing again and read it as you go." };
  }
  return { time: timeCheck, temperature: temperatureCheck };
}

export function calorimetryTableProblems(rows: readonly LabRow[]): string[] {
  const times = rows.map((r) => valueOf(r, "time")).filter((v): v is number => v !== null);
  const problems: string[] = [];
  if (times.length > 0 && !times.some((t) => near(t, 0))) problems.push("You need the temperature of the water at 0 minutes, just before the block goes in.");
  if (new Set(times).size < times.length) problems.push("Two rows have the same time.");
  return problems;
}
