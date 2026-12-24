import { BLANK, derivedCheck, OK, placesOk, placesReason, valueOf, type ColumnDecimals } from "@/lib/domain/labs/cells";
import type { CellCheck, LabRow } from "@/lib/domain/labs/types";
import { balancePoint, WIRE_CM, type BridgeBench } from "./model";

/** How near the true null point a careful tap finds it, cm. */
export const BALANCE_TOLERANCE = 0.3;
/** Within this the needle hardly moves while the protective resistor is in, so the student has likely left it in. */
const NEARLY = 3;

/** One row: known resistance, balance length l, the rest of the wire, and l ÷ (100 − l). */
export function checkBridgeRow(bench: BridgeBench, seed: number, row: LabRow, decimals: ColumnDecimals): Record<string, CellCheck> {
  const known = valueOf(row, "known");
  const balance = valueOf(row, "balance");
  const rest = valueOf(row, "rest");
  const knownCheck: CellCheck = known === null ? BLANK : bench.known.includes(known) ? OK : { ok: false, reason: "The resistance box cannot be set to that." };

  let balanceCheck: CellCheck = OK;
  if (balance === null) balanceCheck = BLANK;
  else if (!placesOk(balance, decimals.balance ?? 1)) balanceCheck = { ok: false, reason: placesReason(decimals.balance ?? 1) };
  else if (known !== null && knownCheck.ok) {
    const gap = Math.abs(balance - balancePoint(known, bench, seed));
    if (gap > NEARLY) balanceCheck = { ok: false, reason: "The bridge does not balance there with this resistance. Slide the jockey until the needle stays on zero." };
    else if (gap > BALANCE_TOLERANCE) balanceCheck = { ok: false, reason: "Near, but the needle still moves there. Take out the protective resistor and find the point again." };
  }

  return {
    known: knownCheck,
    balance: balanceCheck,
    rest: derivedCheck(rest, balance === null ? null : WIRE_CM - balance, decimals.rest ?? 1, "the rest of the wire is 100 − l"),
    ratio: derivedCheck(valueOf(row, "ratio"), balance === null || !rest ? null : balance / rest, decimals.ratio ?? 3, "l ÷ (100 − l)"),
  };
}

export function bridgeTableProblems(rows: readonly LabRow[]): string[] {
  const used = rows.map((r) => valueOf(r, "known")).filter((v): v is number => v !== null);
  return new Set(used).size < used.length ? ["Two rows have the same known resistance. Use a different one for each row."] : [];
}
