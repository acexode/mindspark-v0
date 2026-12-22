import { convert, formatNumber, formatQuantity, unitFamily, unitLabel, UNITS, type UnitId } from "./units";

/**
 * Checking a number with a unit. Pure. The answer key's `answer` is the exact working (17.325 cartons); `rounding`
 * says how a real buyer would round it (up, to a whole carton), and the student must give the rounded value. A
 * right number in another unit of the same family is right (2.5 m for 250 cm). A wrong answer is examined for the
 * usual slips, so the note can say what to look at without giving the number away:
 *  - the right number with the wrong unit picked ("250" with m chosen when it is 250 cm);
 *  - a power-of-ten slip (₦225 where ₦225,000 is meant, cm² against m²);
 *  - the exact value where a rounded one is needed, or rounded the wrong way.
 */
export interface Tolerance {
  absolute?: number;
  percent?: number;
}

export interface Rounding {
  mode: "up" | "down" | "nearest";
  /** Round to a multiple of this: 1 for whole cartons, 100 for whole hundreds of naira, 0.01 for 2 d.p. */
  step: number;
  /** Why it is rounded this way, in the scenario's words: "You cannot buy part of a carton." */
  why: string;
}

export interface NumericKey {
  answer: number;
  unit: UnitId;
  tolerance?: Tolerance;
  rounding?: Rounding;
  noun?: string;
}

export type NumericNote = "converted" | "unit-picked" | "power-of-ten" | "rounding" | "rounding-accepted" | "other-family";

export interface NumericCheck {
  ok: boolean;
  /** The slip found, if any. A right answer may carry "converted" or "rounding-accepted". */
  note: NumericNote | null;
  /** Plain words for the student. Never states the expected number while a try is left. */
  message: string;
}

/** Default when a stage gives none: half a percent, which absorbs rounding in the working but not a slip. */
export const DEFAULT_TOLERANCE: Tolerance = { percent: 0.5 };

/** Rounds to a multiple of `step` without floating-point surprises (3.625 to 0.01 is 3.63, not 3.62). */
export function roundTo(value: number, step: number, mode: Rounding["mode"]): number {
  const inverse = step < 1 ? Math.round(1 / step) : null;
  const scaled = inverse ? value * inverse : value / step;
  const nudge = 1e-9 * Math.max(1, Math.abs(scaled));
  const whole = mode === "up" ? Math.ceil(scaled - nudge) : mode === "down" ? Math.floor(scaled + nudge) : Math.round(scaled + nudge);
  return inverse ? whole / inverse : whole * step;
}

/** The value the student must give: the answer, rounded as the stage says. */
export function expectedValue(key: Pick<NumericKey, "answer" | "rounding">): number {
  return key.rounding ? roundTo(key.answer, key.rounding.step, key.rounding.mode) : key.answer;
}

/** Whether `value` is within the tolerance of `target`. A rounded answer is checked tightly against its step. */
export function within(value: number, target: number, tolerance: Tolerance = DEFAULT_TOLERANCE): boolean {
  const gap = Math.abs(value - target);
  const allowed = Math.max(tolerance.absolute ?? 0, ((tolerance.percent ?? 0) / 100) * Math.abs(target), 1e-9 * Math.max(1, Math.abs(target)));
  return gap <= allowed;
}

function toleranceFor(key: NumericKey): Tolerance {
  // A rounded answer is a definite number: 18 cartons, not "about 18". Allow only float noise around it.
  if (key.rounding) return { absolute: key.rounding.step / 1000 };
  return key.tolerance ?? DEFAULT_TOLERANCE;
}

function powerOfTenSlip(value: number, target: number, tolerance: Tolerance): number | null {
  if (value === 0) return null;
  for (const k of [1, 2, 3, 4, 6, 9]) {
    for (const sign of [1, -1]) {
      if (within(value * 10 ** (sign * k), target, tolerance)) return sign * k;
    }
  }
  return null;
}

export function checkNumeric(key: NumericKey, value: number, unit: UnitId): NumericCheck {
  const label = (u: UnitId) => unitLabel(u, key.noun) || "a plain number";
  if (unitFamily(unit) !== unitFamily(key.unit)) {
    return { ok: false, note: "other-family", message: `${label(unit)} measures ${describe(unit)}, but this answer is ${describe(key.unit)}. Choose a unit that fits.` };
  }
  const expected = expectedValue(key);
  const tolerance = toleranceFor(key);
  const inKeyUnit = convert(value, unit, key.unit);
  const rounding = key.rounding;

  if (within(inKeyUnit, expected, tolerance)) {
    if (unit !== key.unit) {
      return { ok: true, note: "converted", message: `Right: ${formatQuantity(value, unit, key.noun)} is ${formatQuantity(inKeyUnit, key.unit, key.noun)}.` };
    }
    return { ok: true, note: null, message: "Right." };
  }

  if (rounding) {
    // "Nearest" is about presentation, not a real-world limit: an unrounded value that rounds to the answer is right.
    if (rounding.mode === "nearest" && within(roundTo(inKeyUnit, rounding.step, "nearest"), expected, { absolute: rounding.step / 1000 })) {
      return { ok: true, note: "rounding-accepted", message: `Right. Rounded as asked it is ${formatQuantity(expected, key.unit, key.noun)}: ${rounding.why}` };
    }
    const exactHit = within(inKeyUnit, key.answer, key.tolerance ?? DEFAULT_TOLERANCE);
    const otherWays = (["up", "down", "nearest"] as const).filter((m) => m !== rounding.mode).map((m) => roundTo(key.answer, rounding.step, m));
    if (exactHit || otherWays.some((v) => v !== expected && within(inKeyUnit, v, { absolute: rounding.step / 1000 }))) {
      const way = rounding.mode === "up" ? "Round up" : rounding.mode === "down" ? "Round down" : "Round to the nearest step";
      return { ok: false, note: "rounding", message: `Your working is right, but think about the rounding. ${way}: ${rounding.why}` };
    }
  }

  // The right number, but a different unit picked from the list.
  if (unit !== key.unit && within(value, expected, tolerance)) {
    return { ok: false, note: "unit-picked", message: `Your number would be right in ${label(key.unit)}, but you chose ${label(unit)}. Check which unit you worked in.` };
  }

  const power = powerOfTenSlip(inKeyUnit, expected, tolerance);
  if (power !== null) {
    const times = formatNumber(10 ** Math.abs(power));
    const way = power > 0 ? "small" : "big";
    return { ok: false, note: "power-of-ten", message: `Your answer is ${times} times too ${way}. Check your units: ${hintFor(key.unit)}` };
  }
  return { ok: false, note: null, message: "Not quite. Go back over your working, one step at a time." };
}

function describe(unit: UnitId): string {
  const family = unitFamily(unit);
  const words: Record<string, string> = {
    length: "a length", area: "an area", volume: "a volume", money: "an amount of money", power: "a power", energy: "an amount of energy",
    voltage: "a voltage", current: "a current", charge: "a battery capacity", time: "a time", mass: "a mass", force: "a force", moment: "a moment",
    "line-load": "a load per metre", pressure: "a stress or pressure", modulus: "a section modulus", data: "an amount of data", percent: "a percentage", count: "a count",
  };
  return words[family] ?? "a quantity";
}

/** A nudge for power-of-ten slips, by family. */
function hintFor(unit: UnitId): string {
  switch (UNITS[unit].family) {
    case "money":
      return "were you working in naira or in thousands of naira?";
    case "area":
      return "an area unit converts by the square: 1 m² is 10,000 cm².";
    case "volume":
    case "modulus":
      return "a cubed unit converts by the cube: 1 cm³ is 1,000 mm³.";
    case "length":
      return "100 cm make a metre and 1,000 mm make a metre.";
    case "energy":
    case "power":
      return "1 kW is 1,000 W, and 1 kWh is 1,000 Wh.";
    case "moment":
      return "1 kN m is 1,000,000 N mm.";
    case "pressure":
      return "1 N/mm² is 1,000 kN/m².";
    case "data":
      return "1 MB is 1,000,000 bytes here.";
    default:
      return "check each conversion in your working.";
  }
}
