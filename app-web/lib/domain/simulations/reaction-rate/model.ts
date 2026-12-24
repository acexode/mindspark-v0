import { roundTo, seededNoise, seededUniform } from "../random";

/**
 * The disappearing cross: Na₂S₂O₃(aq) + 2HCl(aq) → 2NaCl(aq) + S(s) + SO₂(g) + H₂O(l), in a flask standing on a cross.
 * Sulphur makes the liquid cloudy, and the cross can no longer be seen once the same small amount of it has formed.
 * The acid is in excess and always the same, so the only change is the concentration of the thiosulphate; the rate is
 * proportional to that concentration, and the time taken is inversely proportional to the rate: t = K ÷ c.
 */

export interface RateBench {
  /** The stock solution, mol dm⁻³. */
  stock: number;
  /** Volume of thiosulphate and water together, cm³. */
  total: number;
  /** Volumes of the stock solution to use, cm³. */
  volumes: number[];
  /** K in t = K ÷ c, mol dm⁻³ s: it depends on the room, the acid and how dark the cross is. */
  constant: number;
  /** The concentration of the unlabelled solution, mol dm⁻³. */
  unknown: number;
}

/** How much two runs of the same mixture differ, as a share of the time. */
const RUN_SD = 0.012;

/** Concentration once the stock is made up to the total volume with water, mol dm⁻³. */
export function dilutedConcentration(volume: number, bench: Pick<RateBench, "stock" | "total">): number {
  return (bench.stock * volume) / bench.total;
}

/** Seconds until the cross can no longer be seen, for this concentration of thiosulphate. */
export function crossGone(concentration: number, bench: RateBench, seed: number): number {
  return (bench.constant / concentration) * (1 + seededNoise(seed, `cross:${roundTo(concentration, 4)}`, RUN_SD));
}

/** How clearly the cross shows after `seconds`: 1 sharp, 0 gone. It fades faster and faster as sulphur builds up. */
export function crossShows(seconds: number, gone: number): number {
  return Math.max(0, 1 - (Math.max(0, seconds) / gone) ** 1.7);
}

/** 1000 ÷ t, the measure of rate the table asks for, s⁻¹. */
export function rateOf(seconds: number): number {
  return 1000 / seconds;
}

export function drawRate(setup: { stock: number; total: number; volumes: number[]; constant: { min: number; max: number }; unknown: { min: number; max: number } }, seed: number): RateBench {
  const between = (range: { min: number; max: number }, key: string, places: number) => roundTo(range.min + seededUniform(seed, key) * (range.max - range.min), places);
  return { stock: setup.stock, total: setup.total, volumes: setup.volumes, constant: between(setup.constant, "rate-constant", 2), unknown: between(setup.unknown, "rate-unknown", 3) };
}
