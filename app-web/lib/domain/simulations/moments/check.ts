import { BLANK, derivedCheck, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { balanceMark, PIVOT_MARK, type MomentsBench } from "./model";

/** How near the true balance a careful student sets the mass, cm. */
export const MARK_TOLERANCE = 0.4;

/** One row: the known mass, the mark it hangs at, its distance from the knife edge, and 1/m. */
export function checkMomentsRow(bench: MomentsBench, seed: number, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const mass = valueOf(row, "mass");
  const mark = valueOf(row, "mark");
  const massCheck: CellCheck = mass === null ? BLANK : bench.masses.includes(mass) ? OK : { ok: false, reason: "There is no mass like that on this bench." };

  let markCheck: CellCheck = OK;
  if (mark === null) markCheck = BLANK;
  else if (!placesOk(mark, decimals.mark ?? 1)) markCheck = { ok: false, reason: placesReason(decimals.mark ?? 1) };
  else if (mass !== null && massCheck.ok) {
    const gap = mark - balanceMark(mass, bench, seed);
    if (Math.abs(gap) > MARK_TOLERANCE) markCheck = { ok: false, reason: `The rule is not level with this mass there: its ${gap > 0 ? "right" : "left"} side goes down. Move the mass a little and look at the end of the rule again.` };
  }

  return {
    mass: massCheck,
    mark: markCheck,
    distance: derivedCheck(valueOf(row, "distance"), mark === null ? null : mark - PIVOT_MARK, decimals.distance ?? 1, `d = mark − ${PIVOT_MARK}.0`),
    inverseMass: derivedCheck(valueOf(row, "inverseMass"), mass ? 1 / mass : null, decimals.inverseMass ?? 4, "1 ÷ m"),
  };
}

export function momentsTableProblems(rows: readonly LabRow[]): string[] {
  const used = rows.map((r) => valueOf(r, "mass")).filter((v): v is number => v !== null);
  return new Set(used).size < used.length ? ["Two rows have the same mass. Use a different mass for each row."] : [];
}
