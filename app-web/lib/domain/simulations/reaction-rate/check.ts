import { BLANK, derivedCheck, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { crossGone, dilutedConcentration, rateOf, type RateBench } from "./model";

/** How far a watchful student's time may be from the true one: a share of it, or this many seconds. */
export const TIME_SHARE = 0.08;
export const TIME_SECONDS = 2.5;

/** One row: thiosulphate, water, the concentration they make, the time for the cross to go, and 1000 ÷ t. */
export function checkRateRow(bench: RateBench, seed: number, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const volume = valueOf(row, "volume");
  const water = valueOf(row, "water");
  const time = valueOf(row, "time");
  const volumeCheck: CellCheck = volume === null ? BLANK : bench.volumes.includes(volume) ? OK : { ok: false, reason: "That is not one of the volumes on the method sheet." };

  let waterCheck: CellCheck = OK;
  if (water === null) waterCheck = BLANK;
  else if (volume !== null && Math.abs(volume + water - bench.total) > 1e-6) waterCheck = { ok: false, reason: `Thiosulphate and water must make ${bench.total} cm³ together, so that only the concentration changes.` };

  let timeCheck: CellCheck = OK;
  if (time === null) timeCheck = BLANK;
  else if (!placesOk(time, decimals.time ?? 1)) timeCheck = { ok: false, reason: placesReason(decimals.time ?? 1) };
  else if (volume !== null && volumeCheck.ok) {
    const gone = crossGone(dilutedConcentration(volume, bench), bench, seed);
    const gap = time - gone;
    if (Math.abs(gap) > Math.max(TIME_SECONDS, gone * TIME_SHARE)) timeCheck = { ok: false, reason: gap < 0 ? "Too short: the cross could still be seen then. Time this mixture again." : "Too long: the cross had already gone. Time this mixture again." };
  }

  return {
    volume: volumeCheck,
    water: waterCheck,
    concentration: derivedCheck(valueOf(row, "concentration"), volume === null ? null : dilutedConcentration(volume, bench), decimals.concentration ?? 3, `concentration = ${bench.stock} × V ÷ ${bench.total}`),
    time: timeCheck,
    rate: derivedCheck(valueOf(row, "rate"), time ? rateOf(time) : null, decimals.rate ?? 1, "1000 ÷ t"),
  };
}

export function rateTableProblems(rows: readonly LabRow[]): string[] {
  const used = rows.map((r) => valueOf(r, "volume")).filter((v): v is number => v !== null);
  return new Set(used).size < used.length ? ["Two rows have the same volume of thiosulphate. Use each volume once."] : [];
}
