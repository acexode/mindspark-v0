import { BLANK, derivedCheck, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { finalLength, finalMass, initialMass, SURFACE_WATER, type OsmosisBench } from "./model";

/** A balance read to 0.01 g, with a last-figure slip allowed. */
const BALANCE = 0.021;

/** A rule read to half a millimetre, with one division allowed either way. */
const RULE = 0.51;

/** One row: concentration, mass before and after, the change and the percentage change, for one strip. */
export function checkOsmosisRow(bench: OsmosisBench, seed: number, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const concentration = valueOf(row, "concentration");
  const initial = valueOf(row, "initial");
  const final = valueOf(row, "final");
  const change = valueOf(row, "change");
  const tube = concentration === null ? -1 : bench.concentrations.findIndex((c) => Math.abs(c - concentration) < 1e-6);

  const concentrationCheck: CellCheck = concentration === null ? BLANK : tube < 0 ? { ok: false, reason: "No tube on the bench has that concentration. Read the label." } : OK;

  const mass = (value: number | null, expected: number, wrong: string): CellCheck => {
    if (value === null) return BLANK;
    if (!placesOk(value, decimals.initial ?? 2)) return { ok: false, reason: placesReason(decimals.initial ?? 2) };
    return tube < 0 || Math.abs(value - expected) <= BALANCE ? OK : { ok: false, reason: wrong };
  };
  const blotted = tube < 0 ? 0 : finalMass(tube, bench, seed, true);
  const wet = final !== null && tube >= 0 && Math.abs(final - blotted - SURFACE_WATER) <= BALANCE;

  const cells: Record<string, CellCheck> = {
    concentration: concentrationCheck,
    initial: mass(initial, tube < 0 ? 0 : initialMass(tube, seed), "This is not what the balance showed for this strip before it went in."),
    final: mass(final, blotted, wet ? "This strip was still wet when you weighed it. Blot it dry, then weigh it again." : "This is not what the balance showed for this strip at the end."),
    change: derivedCheck(change, initial !== null && final !== null ? final - initial : null, decimals.change ?? 2, "final mass − initial mass, with a minus sign for a loss"),
    percent: derivedCheck(valueOf(row, "percent"), change !== null && initial ? (100 * change) / initial : null, decimals.percent ?? 1, "change ÷ initial mass × 100"),
  };
  if (!bench.stripLength) return cells;

  const length = valueOf(row, "length");
  let lengthCheck: CellCheck = OK;
  if (length === null) lengthCheck = BLANK;
  else if (!placesOk(length, decimals.length ?? 1)) lengthCheck = { ok: false, reason: placesReason(decimals.length ?? 1) };
  else if (tube >= 0 && Math.abs(length - finalLength(tube, bench, seed)) > RULE) lengthCheck = { ok: false, reason: "The rule did not show that for this strip. Read it again, in millimetres." };
  return {
    ...cells,
    length: lengthCheck,
    stretch: derivedCheck(valueOf(row, "stretch"), length === null ? null : length - bench.stripLength, decimals.stretch ?? 1, `final length − ${bench.stripLength}, with a minus sign for a strip that shrank`),
  };
}

export function osmosisTableProblems(rows: readonly LabRow[]): string[] {
  const used = rows.map((r) => valueOf(r, "concentration")).filter((v): v is number => v !== null);
  return new Set(used).size < used.length ? ["Two rows have the same concentration. Use one row for each tube."] : [];
}
