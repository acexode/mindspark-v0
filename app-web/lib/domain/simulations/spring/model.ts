import { roundTo, seededNoise, seededUniform } from "../random";

/**
 * A spiral spring hung beside a metre rule and loaded with slotted masses. Up to the elastic limit the extension is
 * proportional to the load (Hooke's law, F = ke); past it the spring stretches more for each newton and does not come
 * all the way back. The pointer stands a little in front of the rule, so an eye that is not level with it reads the
 * wrong mark (parallax).
 */

export interface SpringBench {
  /** Force constant, N m⁻¹: the unknown. */
  k: number;
  /** Pointer reading with only the empty hanger, cm. */
  zero: number;
  /** Load at which proportionality ends, N, or null when the bench never reaches it. */
  limit: number | null;
  gravity: number;
}

/** Gap from pointer to rule over the distance from eye to rule: how much of a wrong eye level shows in the reading. */
export const PARALLAX = 0.04;
/** Standard deviation of where the pointer settles, cm. */
const SETTLE_SD = 0.04;
/** How fast the extra stretch grows past the limit, cm at 1 N over. */
const YIELD_CM = 0.9;
/** The part of the extra stretch that stays for good. */
const SET_SHARE = 0.7;

export function load(massGrams: number, bench: Pick<SpringBench, "gravity">): number {
  return (massGrams / 1000) * bench.gravity;
}

/** The extra stretch past the elastic limit, cm. */
function yielded(newtons: number, bench: SpringBench): number {
  return bench.limit === null || newtons <= bench.limit ? 0 : YIELD_CM * (newtons - bench.limit) ** 1.6;
}

/** Extension in cm under this load, for a spring that has carried at most `heaviest` newtons. */
export function extension(newtons: number, bench: SpringBench, heaviest = newtons): number {
  const elastic = (newtons / bench.k) * 100;
  const most = Math.max(newtons, heaviest);
  return elastic + (most > newtons ? SET_SHARE * yielded(most, bench) : yielded(newtons, bench));
}

/** Where the pointer settles on the rule, cm. */
export function pointer(massGrams: number, bench: SpringBench, seed: number, heaviestGrams = massGrams): number {
  return bench.zero + extension(load(massGrams, bench), bench, load(heaviestGrams, bench)) + seededNoise(seed, `spring:${massGrams}`, SETTLE_SD);
}

/** A spring coming back is a hair slow to close up, cm. */
const LAG_CM = 0.06;

/** Where the pointer settles as the masses come off again, cm. The spring has not passed its elastic limit. */
export function pointerUnloading(massGrams: number, bench: SpringBench, seed: number): number {
  return bench.zero + extension(load(massGrams, bench), bench) + LAG_CM + seededNoise(seed, `spring-back:${massGrams}`, SETTLE_SD);
}

/** The mark the pointer seems to stand at for an eye at `eye` cm on the rule, read to a millimetre. */
export function readingFrom(eye: number, pointerCm: number): number {
  return roundTo(pointerCm + (pointerCm - eye) * PARALLAX, 1);
}

/** The pointer on its way to rest `t` seconds after the load changed: a dying oscillation at the loaded spring's own rate. */
export function settling(t: number, from: number, to: number, massGrams: number, k: number): number {
  const rate = Math.sqrt(k / (0.05 + massGrams / 1000));
  return to + (from - to) * Math.exp(-t / 0.55) * Math.cos(rate * t);
}

/** Seconds until the swing is too small to see. */
export const SETTLE_SECONDS = 2.6;

export function drawSpring(setup: { k: { min: number; max: number }; limit?: { min: number; max: number }; gravity: number }, seed: number): SpringBench {
  const between = (range: { min: number; max: number }, key: string) => range.min + seededUniform(seed, key) * (range.max - range.min);
  return {
    k: roundTo(between(setup.k, "spring-k"), 1),
    zero: roundTo(between({ min: 9, max: 13 }, "spring-zero"), 1),
    limit: setup.limit ? roundTo(between(setup.limit, "spring-limit"), 2) : null,
    gravity: setup.gravity,
  };
}
