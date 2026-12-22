import { soluble, type Cation, type Pair, type Salt } from "./ions";

/**
 * What is seen at each step of each test, for any of the ions. Pure chemistry: a step and a salt give one
 * observation, named by an id whose wording is in `words.ts`. What each observation proves is in `key.ts`, which
 * only the server reads.
 *
 * Every test starts with a fresh portion of the salt, so tests never spoil one another. Steps inside a test follow
 * on in the same tube.
 */

export const TEST_IDS = ["water", "naoh", "ammonia", "acid", "barium", "silver", "ring", "flame", "heat"] as const;
export type TestId = (typeof TEST_IDS)[number];

export const STEP_IDS = [
  "water.shake", "water.acid",
  "naoh.drops", "naoh.excess", "naoh.warm",
  "ammonia.drops", "ammonia.excess",
  "acid.add", "acid.warm", "acid.limewater", "acid.dichromate",
  "barium.add", "barium.acid",
  "silver.add", "silver.acid", "silver.ammonia",
  "ring.add",
  "flame.hold",
  "heat.strong", "heat.litmus", "heat.splint",
] as const;
export type StepId = (typeof STEP_IDS)[number];

export function testOf(step: StepId): TestId {
  return step.slice(0, step.indexOf(".")) as TestId;
}

/** A salt, or just a pair of ions (for asking which ions fit what was seen; heating then says nothing). */
export type Sample = Pair & Partial<Pick<Salt, "heat">>;

const HYDROXIDE: Readonly<Record<Cation, string>> = {
  cu2: "ppt-blue", fe2: "ppt-green", fe3: "ppt-rust", zn2: "ppt-white", al3: "ppt-white", pb2: "ppt-white", ca2: "ppt-white", nh4: "ppt-none",
};
/** Hydroxides that dissolve in excess sodium hydroxide: the amphoteric ones, as zincate, aluminate and plumbate. */
const SOLUBLE_IN_NAOH: ReadonlySet<Cation> = new Set(["zn2", "al3", "pb2"]);
/** Hydroxides that dissolve in excess ammonia, as complex ions: [Zn(NH₃)₄]²⁺ colourless, [Cu(NH₃)₄]²⁺ deep blue. */
const SOLUBLE_IN_AMMONIA: ReadonlySet<Cation> = new Set(["zn2", "cu2"]);

const SOLUTION: Partial<Record<Cation, string>> = { cu2: "dissolves-blue", fe2: "dissolves-green", fe3: "dissolves-yellow" };

/** A carbonate that needed dilute nitric acid to dissolve: the acid has already driven off its carbon dioxide. */
export function madeWithAcid(sample: Pair): boolean {
  return !soluble(sample);
}

function afterExcess(cation: Cation, dissolves: ReadonlySet<Cation>, first: string): string {
  if (first === "ppt-none") return "still-none";
  if (!dissolves.has(cation)) return "stays";
  return cation === "cu2" ? "clears-deep-blue" : "clears";
}

export function acidGas(sample: Pair): "co2" | "so2" | null {
  return sample.anion === "co3" ? "co2" : sample.anion === "so3" ? "so2" : null;
}

type Observe = (s: Sample) => string | null;

/** One observation per step, or null where the step cannot be done on this salt. */
const OBSERVE: Readonly<Record<StepId, Observe>> = {
  "water.shake": (s) => (soluble(s) ? (SOLUTION[s.cation] ?? "dissolves-clear") : "insoluble"),
  "water.acid": (s) => {
    if (soluble(s)) return null;
    if (s.anion !== "co3") return s.anion === "so3" ? "fizzes-clear" : "not-dissolved";
    return s.cation === "cu2" ? "fizzes-blue" : s.cation === "fe2" ? "fizzes-green" : "fizzes-clear";
  },
  "naoh.drops": (s) => HYDROXIDE[s.cation],
  "naoh.excess": (s) => afterExcess(s.cation, SOLUBLE_IN_NAOH, HYDROXIDE[s.cation]),
  "naoh.warm": (s) => (s.cation === "nh4" ? "litmus-blue" : "litmus-same"),
  "ammonia.drops": (s) => (s.cation === "ca2" ? "ppt-none" : HYDROXIDE[s.cation]),
  "ammonia.excess": (s) => afterExcess(s.cation, SOLUBLE_IN_AMMONIA, s.cation === "ca2" ? "ppt-none" : HYDROXIDE[s.cation]),
  "acid.add": (s) => {
    const gas = acidGas(s);
    if (gas) return gas === "co2" ? "fizz" : "sulphur-smell";
    return s.cation === "pb2" ? "ppt-white" : "no-change";
  },
  "acid.warm": (s) => (s.cation === "pb2" && !acidGas(s) ? "ppt-clears-hot" : null),
  "acid.limewater": (s) => (acidGas(s) ? "milky" : null),
  "acid.dichromate": (s) => (acidGas(s) === "so2" ? "dichromate-green" : acidGas(s) === "co2" ? "dichromate-same" : null),
  "barium.add": (s) => (["so4", "so3", "co3"].includes(s.anion) && !madeWithAcid(s) ? "ppt-white" : "ppt-none"),
  "barium.acid": (s) => (madeWithAcid(s) ? null : s.anion === "so4" ? "stays" : s.anion === "so3" || s.anion === "co3" ? "clears" : null),
  "silver.add": (s) => (["cl", "so3", "co3"].includes(s.anion) && !madeWithAcid(s) ? "ppt-white" : "ppt-none"),
  "silver.acid": (s) => (madeWithAcid(s) ? null : s.anion === "cl" ? "stays" : s.anion === "so3" || s.anion === "co3" ? "clears" : null),
  "silver.ammonia": (s) => (s.anion === "cl" && !madeWithAcid(s) ? "clears" : null),
  "ring.add": (s) => (madeWithAcid(s) ? null : s.anion === "no3" ? "ring" : "no-ring"),
  "flame.hold": (s) => (s.cation === "cu2" ? "flame-green" : s.cation === "ca2" ? "flame-brick" : s.cation === "pb2" ? "flame-pale" : "flame-none"),
  "heat.strong": (s) => (s.heat ? s.heat.result : null),
  "heat.litmus": (s) => {
    const r = s.heat?.result;
    if (r === "choking") return "litmus-to-blue";
    return r === "brown-fumes" || r === "steamy" || r === "red-brown" ? "litmus-to-red" : null;
  },
  "heat.splint": (s) => {
    const r = s.heat?.result;
    if (r === "brown-fumes") return "relights";
    return r === "choking" || r === "steamy" || r === "red-brown" ? "goes-out" : null;
  },
};

export function observe(step: StepId, sample: Sample): string | null {
  return OBSERVE[step](sample);
}

/** The step in the same tube that must come first, if any. */
const AFTER: Partial<Record<StepId, StepId>> = {
  "water.acid": "water.shake",
  "naoh.excess": "naoh.drops", "naoh.warm": "naoh.excess",
  "ammonia.excess": "ammonia.drops",
  "acid.warm": "acid.add", "acid.limewater": "acid.add", "acid.dichromate": "acid.add",
  "barium.acid": "barium.add",
  "silver.acid": "silver.add", "silver.ammonia": "silver.acid",
  "heat.litmus": "heat.strong", "heat.splint": "heat.strong",
};

/** Tests done on the solution, which has to be made first; the flame test and heating use the solid. */
const NEEDS_SOLUTION: ReadonlySet<TestId> = new Set(["naoh", "ammonia", "acid", "barium", "silver", "ring"]);

export function solutionReady(done: ReadonlySet<StepId>, sample: Pair): boolean {
  return done.has("water.shake") && (soluble(sample) || done.has("water.acid"));
}

/** Why a step cannot be done now, or null when it can. The words are safe to show: they say only what is visible. */
export function blocked(step: StepId, sample: Sample, done: ReadonlySet<StepId>): string | null {
  const test = testOf(step);
  if (NEEDS_SOLUTION.has(test) && !solutionReady(done, sample)) {
    return done.has("water.shake") ? "Dissolve the solid in dilute nitric acid first." : "Make a solution of the salt first.";
  }
  if (step === "ring.add" && madeWithAcid(sample)) {
    return "This solution was made with nitric acid, so it is full of nitrate already. The test would say nothing about the salt.";
  }
  const before = AFTER[step];
  if (before && !done.has(before)) return "Do the step before this one first.";
  return observe(step, sample) === null ? "Nothing in this tube to do that with." : null;
}

/** The steps of a test that can be offered on this salt now or later, in order: a step with nothing to act on is left out. */
export function stepsOf(test: TestId, sample: Sample, done: ReadonlySet<StepId>): StepId[] {
  return STEP_IDS.filter((id) => {
    if (testOf(id) !== test) return false;
    const before = AFTER[id];
    // Only once the tube has shown it does it become clear whether the next step makes sense.
    return !before || (done.has(before) && observe(id, sample) !== null);
  });
}
