import { roundTo, roundToStep, seededNoise, seededUniform } from "../random";

/**
 * Acid–base titration: acid in the burette, a pipetted volume of base in the conical flask with a few drops of
 * indicator. The end point is where the moles of acid run in match the base in the ratio of the equation:
 *
 *   n(acid) / n(base) = a / b   so   Va = (Cb × Vb × a / b) / Ca
 *
 * The acid's concentration is the unknown, drawn from the experiment's range by the attempt's seed. Each run's
 * colour change lands a little either side of the true end point (seeded), as a real one does from drop size and
 * judgement, and each run starts from a different initial burette reading.
 */

export type Indicator = "methyl-orange" | "phenolphthalein";

export interface TitrationBench {
  /** Acid concentration in mol dm⁻³ (the unknown). */
  acidConcentration: number;
  /** Base concentration in mol dm⁻³ (given). */
  baseConcentration: number;
  /** Volume of base pipetted into the flask, cm³. */
  baseVolume: number;
  /** Mole ratio from the balanced equation: `acid` mol of acid react with `base` mol of base. */
  ratio: { acid: number; base: number };
  indicator: Indicator;
  /** Burette capacity, cm³. */
  capacity: number;
}

/** One drop from a burette, cm³. */
export const DROP_VOLUME = 0.05;
/** A burette is read to half its smallest (0.1 cm³) division. */
export const BURETTE_STEP = 0.05;
/** Standard deviation of where a run's colour change is judged, cm³ (about a drop). */
export const ENDPOINT_SD = 0.04;

/** The true end-point volume of acid, cm³. */
export function endpointVolume(bench: Pick<TitrationBench, "acidConcentration" | "baseConcentration" | "baseVolume" | "ratio">): number {
  if (bench.acidConcentration <= 0) return 0;
  const baseMoles = (bench.baseConcentration * bench.baseVolume) / 1000;
  const acidMoles = (baseMoles * bench.ratio.acid) / bench.ratio.base;
  return (acidMoles / bench.acidConcentration) * 1000;
}

/** The acid's concentration from a mean titre: what the student is asked to work out. */
export function acidConcentrationFromTitre(meanTitre: number, bench: Pick<TitrationBench, "baseConcentration" | "baseVolume" | "ratio">): number | null {
  if (meanTitre <= 0) return null;
  const baseMoles = (bench.baseConcentration * bench.baseVolume) / 1000;
  return ((baseMoles * bench.ratio.acid) / bench.ratio.base / meanTitre) * 1000;
}

/** The attempt's unknown concentration: uniform in [min, max], to three decimal places as a label would give it. */
export function drawConcentration(range: { min: number; max: number }, seed: number): number {
  return roundTo(range.min + seededUniform(seed, "acid-concentration") * (range.max - range.min), 3);
}

/** The burette reading a run starts from: refilled to somewhere near the top, never exactly the same twice. */
export function initialReading(seed: number, run: number): number {
  return roundToStep(seededUniform(seed, `initial:${run}`) * 1.6, BURETTE_STEP);
}

/** Where this run's colour change happens, cm³ of acid added: the true end point give or take about a drop. */
export function runEndpoint(bench: TitrationBench, seed: number, run: number): number {
  return Math.max(DROP_VOLUME, endpointVolume(bench) + seededNoise(seed, `endpoint:${run}`, ENDPOINT_SD));
}

/** The burette scale reading after `added` cm³ have run out from `initial`, as a student reads it. */
export function buretteReading(initial: number, added: number): number {
  return roundToStep(initial + added, BURETTE_STEP);
}

/**
 * The flask's state after `added` cm³: before the end point the base colour holds; within a few drops a flash of
 * the end colour appears where each drop lands and fades; at the end point the colour changes for good, and well
 * past it the solution shows the excess-acid colour.
 */
export type FlaskPhase = "base" | "near" | "end" | "excess";

export function flaskPhase(added: number, endpoint: number): FlaskPhase {
  if (added >= endpoint + 0.6) return "excess";
  if (added >= endpoint) return "end";
  if (added >= endpoint - 0.5) return "near";
  return "base";
}

/** Indicator colours by phase, as names the engine maps to its own tokens. */
export const INDICATOR_COLOURS: Readonly<Record<Indicator, Record<FlaskPhase, string>>> = {
  "methyl-orange": { base: "yellow", near: "yellow", end: "orange", excess: "red" },
  phenolphthalein: { base: "pink", near: "pink", end: "colourless", excess: "colourless" },
};

/** Titres that agree: within `spread` cm³ of each other (WAEC asks for 0.10 to 0.20). Returns the largest such group. */
export function concordantTitres(titres: readonly number[], spread = 0.2): number[] {
  const sorted = [...titres].filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  let best: number[] = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const group = sorted.filter((t) => t >= sorted[i] - 1e-9 && t - sorted[i] <= spread + 1e-9);
    if (group.length > best.length) best = group;
  }
  return best;
}

export function mean(values: readonly number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}
