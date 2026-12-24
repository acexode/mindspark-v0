import { leastSquares, type LineFit, type Point } from "@/lib/domain/labs/fit";
import { roundTo, seededNoise, seededUniform } from "../random";

/**
 * The method of mixtures: a metal block from boiling water goes into cooler water in a copper calorimeter. The block
 * gives heat to the water quickly; the water, once it is warmer than the room, loses heat to it slowly. Two bodies,
 * two rates (block at T, water with its calorimeter at θ, room at θ₀):
 *
 *     Cb dT/dt = −h (T − θ)          Cw dθ/dt = h (T − θ) − k (θ − θ₀)
 *
 * solved exactly below. The peak on the thermometer is a little under what a perfectly lagged calorimeter would
 * reach, which is why the cooling line is drawn back to the moment of mixing.
 */

export interface CalorimetryBench {
  /** Specific heat capacity of the block, J kg⁻¹ K⁻¹: the unknown. */
  c: number;
  /** Masses in grams, as weighed. */
  block: number;
  water: number;
  calorimeter: number;
  /** The water, the calorimeter and the room at the start, °C. */
  start: number;
  /** The block in boiling water, °C. */
  hot: number;
  /** Minutes between readings, and the last reading. */
  every: number;
  last: number;
}

export const C_WATER = 4200;
export const C_COPPER = 400;
/** Heat passed from block to stirred water for each kelvin between them, W K⁻¹. */
const TO_WATER = 7;
/** Heat lost to the room for each kelvin above it, W K⁻¹: an unlagged calorimeter. */
const TO_ROOM = 0.6;
/** How steady the thread of the thermometer is, °C. */
const THREAD_SD = 0.05;
/** From here on the block and the water are at one temperature and only cooling is left, minutes. */
export const COOLING_FROM = 1.5;

/** Heat needed to warm the water and its calorimeter by one kelvin, J K⁻¹. */
export function waterSide(bench: Pick<CalorimetryBench, "water" | "calorimeter">): number {
  return (bench.water * C_WATER + bench.calorimeter * C_COPPER) / 1000;
}

/** The water's temperature some minutes after the block goes in, °C. */
export function waterTemperature(minutes: number, bench: CalorimetryBench): number {
  if (minutes <= 0) return bench.start;
  const t = minutes * 60;
  const a = TO_WATER / ((bench.block * bench.c) / 1000);
  const b = TO_WATER / waterSide(bench);
  const k = TO_ROOM / waterSide(bench);
  const sum = a + b + k;
  const root = Math.sqrt(sum * sum - 4 * a * k);
  const slow = (-sum + root) / 2;
  const fast = (-sum - root) / 2;
  return bench.start + (b * (bench.hot - bench.start) * (Math.exp(slow * t) - Math.exp(fast * t))) / (slow - fast);
}

/** What the thermometer shows at one of the reading times, read to 0.1 °C. */
export function thermometer(minutes: number, bench: CalorimetryBench, seed: number): number {
  return roundTo(waterTemperature(minutes, bench) + seededNoise(seed, `calorimetry:${roundTo(minutes, 2)}`, THREAD_SD), 1);
}

export function readingTimes(bench: Pick<CalorimetryBench, "every" | "last">): number[] {
  return Array.from({ length: Math.round(bench.last / bench.every) + 1 }, (_, i) => roundTo(i * bench.every, 2));
}

/** The readings after the peak, when the water is only cooling. */
export function coolingPoints(points: readonly Point[]): Point[] {
  return points.filter((p) => p.x >= COOLING_FROM - 1e-9);
}

/** The straight cooling line through the later readings; its value at 0 min is the corrected temperature. */
export function coolingLine(points: readonly Point[]): LineFit | null {
  const later = coolingPoints(points);
  return later.length >= 3 ? leastSquares(later) : null;
}

/** Heat gained by the water and calorimeter, J. */
export function heatGained(final: number, start: number, bench: Pick<CalorimetryBench, "water" | "calorimeter">): number {
  return waterSide(bench) * (final - start);
}

/** Heat lost by the block equals heat gained: c = Q ÷ (m × fall in the block's temperature). */
export function specificHeat(final: number, start: number, bench: Pick<CalorimetryBench, "water" | "calorimeter" | "block" | "hot">): number {
  return heatGained(final, start, bench) / ((bench.block / 1000) * (bench.hot - final));
}

export interface CalorimetryRanges {
  metals: number[];
  block: { min: number; max: number };
  water: { min: number; max: number };
  calorimeter: { min: number; max: number };
  every: number;
  last: number;
}

export function drawCalorimetry(setup: CalorimetryRanges, seed: number): CalorimetryBench {
  const between = (range: { min: number; max: number }, key: string, places: number) => roundTo(range.min + seededUniform(seed, `calorimetry-${key}`) * (range.max - range.min), places);
  return {
    c: setup.metals[Math.floor(seededUniform(seed, "calorimetry-metal") * setup.metals.length)],
    block: between(setup.block, "block", 1),
    water: between(setup.water, "water", 1),
    calorimeter: between(setup.calorimeter, "calorimeter", 1),
    // A Nigerian classroom, and water boiling a little under 100 °C a few hundred metres above the sea.
    start: between({ min: 26.5, max: 29 }, "start", 1),
    hot: between({ min: 98.6, max: 99.8 }, "hot", 1),
    every: setup.every,
    last: setup.last,
  };
}
