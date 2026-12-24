import { roundTo, seededNoise, seededUniform } from "../random";

/**
 * A metre bridge: a known resistance R in the left gap, the unknown X in the right, and a jockey that touches a
 * uniform wire 100 cm long. At one point, l cm from the left end, no current flows in the galvanometer:
 *
 *     R / X = l / (100 − l)
 *
 * Off that point the galvanometer swings one way or the other. Its current comes from the bridge as one source
 * (Thévenin): the difference in potential between the middle strip and the jockey, over the resistance in its path.
 */

export interface BridgeBench {
  /** The unknown resistance X, Ω. */
  unknown: number;
  /** Resistances the box in the left gap can be set to, Ω. */
  known: number[];
}

export const WIRE_CM = 100;
/** Potential difference across the wire, V: a 2 V accumulator, less what is lost in the leads. */
const ACROSS = 1.5;
const WIRE_OHMS = 5;
const GALVANOMETER_OHMS = 50;
/** The resistor put in series with the galvanometer until the balance point is nearly found. */
export const PROTECTIVE_OHMS = 2000;
/** Current for one division of the galvanometer, A, and the divisions each side of zero. */
const PER_DIVISION = 30e-6;
export const DIVISIONS = 30;
/**
 * Under half a division the needle is seen to stay on zero. A millimetre of wire is a little under one division, so
 * the nearest millimetre to the balance point always rests on zero, wherever between two marks that point lies.
 */
export const ON_ZERO = 0.5;
/** How far the wire's small unevenness moves the balance point, cm. */
const WIRE_SD = 0.12;

export function balanceLength(known: number, unknown: number): number {
  return (WIRE_CM * known) / (known + unknown);
}

/** Where this wire really balances for a known resistance, cm from the left end. */
export function balancePoint(known: number, bench: BridgeBench, seed: number): number {
  return balanceLength(known, bench.unknown) + seededNoise(seed, `bridge:${known}`, WIRE_SD);
}

export interface Deflection {
  /** Divisions right (+) or left (−) of zero, no further than the stops. */
  divisions: number;
  /** The needle is against its stop: more current than the scale can show. */
  offScale: boolean;
}

export function deflection(jockey: number, known: number, bench: BridgeBench, seed: number, isProtected: boolean): Deflection {
  const volts = (ACROSS * (jockey - balancePoint(known, bench, seed))) / WIRE_CM;
  const part = jockey / WIRE_CM;
  const source = (known * bench.unknown) / (known + bench.unknown) + WIRE_OHMS * part * (1 - part);
  const divisions = volts / (source + GALVANOMETER_OHMS + (isProtected ? PROTECTIVE_OHMS : 0)) / PER_DIVISION;
  const offScale = Math.abs(divisions) > DIVISIONS;
  return { divisions: offScale ? Math.sign(divisions) * DIVISIONS : divisions, offScale };
}

export function unknownFromGradient(gradient: number): number {
  return 1 / gradient;
}

export function drawUnknown(range: { min: number; max: number }, seed: number): number {
  return roundTo(range.min + seededUniform(seed, "bridge-x") * (range.max - range.min), 1);
}
