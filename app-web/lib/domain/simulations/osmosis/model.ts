import { roundTo, seededNoise, seededUniform } from "../random";

/**
 * Osmosis in plant tissue: strips of potato or yam left in solutions of different concentration. Where the solution
 * is weaker than the cell sap the strip takes in water and gains mass; where it is stronger the strip loses water.
 * At one concentration in between there is no change: the solution is isotonic with the tissue.
 *
 * The equilibrium change follows a hyperbola in the concentration of dissolved particles x (one per molecule of
 * sugar, nearly two per unit of salt), as the van 't Hoff relation makes a cell's water volume do:
 *
 *     percent = P × (x₀ − x) / (K + x)     with P = GAIN × K / x₀
 *
 * GAIN and K are chosen to give what a class finds with potato: about +18% in distilled water, about −30% in 1.0 mol
 * dm⁻³ sucrose, with no change near 0.3. The strip approaches it as 1 − e^(−t/τ). Each strip differs a little.
 */

export interface OsmosisBench {
  /** Solutions laid out, mol dm⁻³, weakest first. */
  concentrations: number[];
  /** Dissolved particles per formula unit: 1 for sugar, about 1.9 for sodium chloride. */
  particles: number;
  /** The concentration with no change for this attempt's tissue, mol dm⁻³. */
  isotonic: number;
  minutes: number;
  /** Length every strip was cut to, mm, where the strips are measured as well as weighed. */
  stripLength?: number;
}

/** Percent gained in pure water, given time. */
export const FULL_GAIN = 18;
const K = 1.84;
/** Time constant of the exchange for a strip about a centimetre thick, minutes. */
export const TAU_MINUTES = 25;
/** How much one strip differs from the next, in percent points. */
const STRIP_SD = 0.5;
/** Water clinging to a strip that is not blotted, grams. */
export const SURFACE_WATER = 0.22;

/** The percentage change in mass once nothing more moves. */
export function equilibriumChange(concentration: number, bench: Pick<OsmosisBench, "particles" | "isotonic">): number {
  const x = concentration * bench.particles;
  const x0 = bench.isotonic * bench.particles;
  return (((FULL_GAIN * K) / x0) * (x0 - x)) / (K + x);
}

/** The percentage change after some minutes. */
export function changeAt(concentration: number, minutes: number, bench: Pick<OsmosisBench, "particles" | "isotonic">): number {
  return equilibriumChange(concentration, bench) * (1 - Math.exp(-Math.max(0, minutes) / TAU_MINUTES));
}

export function drawIsotonic(range: { min: number; max: number }, seed: number): number {
  return roundTo(range.min + seededUniform(seed, "isotonic") * (range.max - range.min), 3);
}

/** A strip as cut: near 5 g, no two alike, on a balance reading to 0.01 g. */
export function initialMass(tube: number, seed: number): number {
  return roundTo(4.6 + seededUniform(seed, `strip:${tube}`) * 0.9, 2);
}

/** The strip's mass at the end, blotted or straight from the solution. */
export function finalMass(tube: number, bench: OsmosisBench, seed: number, blotted: boolean): number {
  const percent = changeAt(bench.concentrations[tube], bench.minutes, bench) + seededNoise(seed, `change:${tube}`, STRIP_SD);
  return roundTo(initialMass(tube, seed) * (1 + percent / 100) + (blotted ? 0 : SURFACE_WATER), 2);
}

/** How much two strips differ in length after the same change in volume, mm. */
const LENGTH_SD = 0.15;

/**
 * A strip's length at the end, mm, read off a rule to half a millimetre. The gain or loss is water, so volume follows
 * mass; a strip swells the same in every direction, so its length follows the cube root of its volume.
 */
export function finalLength(tube: number, bench: OsmosisBench, seed: number): number {
  const cut = bench.stripLength ?? 0;
  const volume = finalMass(tube, bench, seed, true) / initialMass(tube, seed);
  return Math.round((cut * Math.cbrt(volume) + seededNoise(seed, `length:${tube}`, LENGTH_SD)) * 2) / 2;
}

/** How far a strip droops when held at one end: 0 firm (turgid), 1 quite floppy (flaccid). */
export function floppiness(percent: number): number {
  return Math.min(1, Math.max(0, (2 - percent) / 22));
}

/** Where a set of points crosses y = 0, by straight lines between neighbours: how the value is read from a graph. */
export function zeroCrossing(points: ReadonlyArray<{ x: number; y: number }>): number | null {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  for (let i = 1; i < sorted.length; i += 1) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (a.y === 0) return a.x;
    if (a.y > 0 && b.y <= 0) return a.x + ((b.x - a.x) * a.y) / (a.y - b.y);
  }
  return null;
}

/** The value at x on straight lines between neighbouring points. */
export function readAt(points: ReadonlyArray<{ x: number; y: number }>, x: number): number | null {
  const sorted = [...points].sort((a, b) => a.x - b.x);
  for (let i = 1; i < sorted.length; i += 1) {
    const a = sorted[i - 1];
    const b = sorted[i];
    if (x >= a.x && x <= b.x && b.x > a.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  }
  return null;
}
