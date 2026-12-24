import { roundTo, seededNoise, seededUniform } from "../random";

/**
 * A metre rule balanced on a knife edge at its own centre of gravity, with an object of unknown mass M hung a fixed
 * distance to the left and a known mass m slid along the right until the rule is level. Then, by the principle of
 * moments, M × a = m × d, so d is proportional to 1/m and the gradient of d against 1/m is M × a.
 */

export interface MomentsBench {
  /** The unknown mass M, g. */
  object: number;
  /** How far left of the knife edge it hangs, cm. */
  arm: number;
  /** Known masses that can be hung on the right, g. */
  masses: number[];
}

/** The knife edge: the mark where this uniform rule balances by itself, cm. */
export const PIVOT_MARK = 50;
/** The furthest mark a loop of thread can hang from without slipping off, cm. */
export const LAST_MARK = 99;
/** How hard the rule is to tip, g cm for each degree: its weight hangs a little below the knife edge. */
const STIFFNESS = 52;
/** Within this many degrees the rule is seen to be level: the nearest millimetre to the balance point always is. */
export const LEVEL = 0.1;
/** The rule's end comes to rest on the bench. */
export const MAX_TILT = 7;
/** Thickness of the threads and small faults in the rule, cm. */
const THREAD_SD = 0.09;

/** Distance from the knife edge at which a known mass balances the object, cm. */
export function balanceDistance(mass: number, bench: MomentsBench): number {
  return (bench.object * bench.arm) / mass;
}

/** The mark on the rule where this mass really balances it. */
export function balanceMark(mass: number, bench: MomentsBench, seed: number): number {
  return PIVOT_MARK + balanceDistance(mass, bench) + seededNoise(seed, `moments:${mass}`, THREAD_SD);
}

/** The rule's slope in degrees with the mass at this mark: above zero, the right-hand end is down. */
export function tilt(mark: number, mass: number, bench: MomentsBench, seed: number): number {
  const turning = mass * (mark - balanceMark(mass, bench, seed));
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, turning / STIFFNESS));
}

export function massFromGradient(gradient: number, arm: number): number {
  return gradient / arm;
}

export function drawObject(range: { min: number; max: number }, seed: number): number {
  return roundTo(range.min + seededUniform(seed, "moments-object") * (range.max - range.min), 1);
}
