import { BLANK, derivedCheck, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { concordantTitres, endpointVolume, type TitrationBench } from "./model";

/** An accurate run's titre may be this far from the true end point (cm³): a couple of drops either side. */
export const ACCURATE_TOLERANCE = 0.3;
/** A rough run is quick: it may overshoot by this much (cm³), never stop short by more than an accurate run. */
export const ROUGH_OVERSHOOT = 3;
/** Titres that agree to this (cm³) may be averaged. */
export const CONCORDANT_SPREAD = 0.2;

/** One row: final and initial burette readings (cm³) and the titre, final − initial. Row 0 is the rough run. */
export function checkTitrationRow(bench: TitrationBench, row: LabRow, index: number, decimals: ColumnDecimals): Record<string, CellCheck> {
  const initial = valueOf(row, "initial");
  const final = valueOf(row, "final");
  const places = decimals.final ?? 2;

  const reading = (value: number | null): CellCheck => {
    if (value === null) return BLANK;
    if (value < 0 || value > bench.capacity) return { ok: false, reason: `A burette reads from 0.00 to ${bench.capacity.toFixed(2)} cm³.` };
    if (!placesOk(value, places)) return { ok: false, reason: placesReason(places) };
    return OK;
  };
  const initialCheck = reading(initial);
  let finalCheck = reading(final);

  if (finalCheck.ok && initialCheck.ok && initial !== null && final !== null) {
    const titre = final - initial;
    const endpoint = endpointVolume(bench);
    if (titre <= 0) finalCheck = { ok: false, reason: "The final reading is bigger than the initial one: the burette is read from the top down." };
    else if (titre < endpoint - ACCURATE_TOLERANCE) {
      finalCheck = { ok: false, reason: "The run stopped before the colour change. Repeat it and wait for the change that stays when you swirl." };
    } else if (index > 0 && titre > endpoint + ACCURATE_TOLERANCE) {
      finalCheck = { ok: false, reason: "This run went past the end point. Repeat it, adding the acid a drop at a time near the end." };
    } else if (index === 0 && titre > endpoint + ROUGH_OVERSHOOT) {
      finalCheck = { ok: false, reason: "Even for a rough run this is far past the end point. Watch the flask as you run the acid in." };
    }
  }

  return {
    initial: initialCheck,
    final: finalCheck,
    titre: derivedCheck(valueOf(row, "titre"), initial !== null && final !== null ? final - initial : null, decimals.titre ?? 2, "titre = final reading − initial reading"),
  };
}

/** The accurate titres (every row but the rough one), as written by the student. */
export function accurateTitres(rows: readonly LabRow[]): number[] {
  return rows.slice(1).map((r) => valueOf(r, "titre")).filter((v): v is number => v !== null);
}

export function titrationTableProblems(rows: readonly LabRow[]): string[] {
  const titres = accurateTitres(rows);
  if (titres.length >= 2 && concordantTitres(titres, CONCORDANT_SPREAD).length < 2) {
    return [`No two of your accurate titres agree within ${CONCORDANT_SPREAD.toFixed(2)} cm³ yet. Do another careful run.`];
  }
  return [];
}
