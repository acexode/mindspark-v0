import { ANIONS, CATIONS, exists, soluble, type Anion, type Cation, type Pair } from "./ions";
import { observe, testOf, type Sample, type StepId, type TestId } from "./reactions";

/**
 * What each observation proves: the marking key for the Inference column, and the working-out of which ions still fit
 * everything the student has seen. SERVER ONLY by convention: components import `reactions.ts` and `words.ts`, never
 * this (a guard test checks it).
 */

/** Accepted inferences for each step and observation. The first is the full answer; others are true but say less. */
const INFERENCE_KEY: Readonly<Record<StepId, Readonly<Record<string, readonly string[]>>>> = {
  "water.shake": { "dissolves-clear": ["no-colour"], "dissolves-blue": ["cu"], "dissolves-green": ["fe2"], "dissolves-yellow": ["fe3"], insoluble: ["insoluble"] },
  "water.acid": { "fizzes-clear": ["co3-clear"], "fizzes-blue": ["co3-cu"], "fizzes-green": ["co3-fe2"], "not-dissolved": ["not-co3"] },
  "naoh.drops": { "ppt-white": ["zn-al-pb-ca"], "ppt-blue": ["cu"], "ppt-green": ["fe2"], "ppt-rust": ["fe3"], "ppt-none": ["nh4-maybe"] },
  "naoh.excess": { clears: ["zn-al-pb"], "still-none": ["nh4-maybe"] },
  "naoh.warm": { "litmus-blue": ["nh4"], "litmus-same": ["no-nh4"] },
  "ammonia.drops": { "ppt-white": ["zn-al-pb"], "ppt-blue": ["cu"], "ppt-green": ["fe2"], "ppt-rust": ["fe3"], "ppt-none": ["ca-nh4"] },
  "ammonia.excess": { clears: ["zn"], "clears-deep-blue": ["cu"], "still-none": ["ca-nh4"] },
  "acid.add": { fizz: ["co3"], "sulphur-smell": ["so3"], "ppt-white": ["pb"], "no-change": ["none"] },
  "acid.warm": { "ppt-clears-hot": ["pb"] },
  "acid.limewater": {},
  "acid.dichromate": { "dichromate-green": ["so3"], "dichromate-same": ["not-so3"] },
  "barium.add": { "ppt-white": ["so4-so3-co3"], "ppt-none": ["no-so4"] },
  "barium.acid": { stays: ["so4"], clears: ["so3-co3"] },
  "silver.add": { "ppt-white": ["cl-so3-co3"], "ppt-none": ["no-cl"] },
  "silver.acid": { stays: ["cl"], clears: ["so3-co3"] },
  "silver.ammonia": { clears: ["cl"] },
  "ring.add": { ring: ["no3"], "no-ring": ["no-no3"] },
  "flame.hold": { "flame-green": ["cu"], "flame-brick": ["ca"], "flame-pale": ["pb"], "flame-none": ["no-flame"] },
  "heat.strong": { "colour-water": ["hydrated"], water: ["hydrated"], "brown-fumes": ["no3"], sublimes: ["nh4"], steamy: ["cl-hydrated"], "red-brown": ["fe2"], choking: ["nh4"] },
  "heat.litmus": { "litmus-to-blue": ["basic"], "litmus-to-red": ["acidic"] },
  "heat.splint": { relights: ["oxygen"], "goes-out": ["no-oxygen"] },
};

/** A precipitate that stays in excess is read together with its colour, seen the step before. */
const STAYS_BY_COLOUR: Readonly<Partial<Record<StepId, Readonly<Record<string, string>>>>> = {
  "naoh.excess": { "ppt-white": "ca", "ppt-blue": "cu", "ppt-green": "fe2", "ppt-rust": "fe3" },
  "ammonia.excess": { "ppt-white": "al-pb", "ppt-green": "fe2", "ppt-rust": "fe3" },
};

export function acceptedInferences(step: StepId, sample: Sample): readonly string[] {
  const seen = observe(step, sample);
  if (seen === null) return [];
  // Both gases turn lime water milky; only the smell, noticed the step before, tells them apart.
  if (step === "acid.limewater") return sample.anion === "co3" ? ["co3", "co3-so3"] : ["co3-so3"];
  const byColour = seen === "stays" ? STAYS_BY_COLOUR[step] : undefined;
  if (byColour) {
    const first = observe(step === "naoh.excess" ? "naoh.drops" : "ammonia.drops", sample);
    const id = first === null ? undefined : byColour[first];
    return id ? [id] : [];
  }
  return INFERENCE_KEY[step][seen] ?? [];
}

export interface Candidates {
  cations: Cation[];
  anions: Anion[];
}

const SAYS_NOTHING_OF_CATION: ReadonlySet<TestId> = new Set(["barium", "silver", "ring"]);
const SAYS_NOTHING_OF_ANION: ReadonlySet<TestId> = new Set(["naoh", "ammonia", "flame"]);

/** Heating depends on the whole salt, not on one ion, so by itself it proves only what it shows of a nitrate. */
function consistent(step: StepId, sample: Sample, pair: Pair): boolean {
  if (testOf(step) === "heat") return observe("heat.strong", sample) !== "brown-fumes" || pair.anion === "no3";
  return observe(step, pair) === observe(step, sample);
}

/**
 * Every ion that still fits all the steps done, out of all the ions of the practical: a student has enough evidence
 * when one positive and one negative ion are left. The two are worked out apart: "it is a soluble sulphate, so it
 * cannot be lead's" is true, but the practical wants a test that shows it.
 */
export function candidates(sample: Sample, done: readonly StepId[]): Candidates {
  // Whether the salt dissolved in water decides how the solution was made, so it holds for every pair considered.
  const water = done.filter((step) => testOf(step) === "water");
  const pairs = CATIONS.flatMap((cation) => ANIONS.map((anion): Pair => ({ cation, anion })))
    .filter(exists)
    .filter((pair) => water.length === 0 || soluble(pair) === soluble(sample));
  const fits = (pool: readonly Pair[], silent: ReadonlySet<TestId>) => done.every((step) => silent.has(testOf(step)) || pool.some((pair) => consistent(step, sample, pair)));
  return {
    cations: CATIONS.filter((c) => fits(pairs.filter((p) => p.cation === c), SAYS_NOTHING_OF_CATION)),
    anions: ANIONS.filter((a) => fits(pairs.filter((p) => p.anion === a), SAYS_NOTHING_OF_ANION)),
  };
}
