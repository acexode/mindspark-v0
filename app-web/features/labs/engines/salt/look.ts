import type { Cation, Salt } from "@/lib/domain/simulations/salt-analysis/ions";
import { acidGas, madeWithAcid, observe, testOf, type StepId, type TestId } from "@/lib/domain/simulations/salt-analysis/reactions";

/**
 * What the tube looks like before and after each step, as a few numbers and colour names the drawing turns into
 * glass and liquid. Colour names are the `--chem-*` tokens.
 */
export interface TubeLook {
  /** Liquid height, 0 to 1 of the tube. */
  level: number;
  liquid: string;
  /** How strongly the liquid is coloured, 0 to 1. */
  strength: number;
  ppt: { colour: string; amount: number; kind: "gel" | "chalk"; /** It dissolves away before it comes back like this, as when a hot tube cools. */ again?: boolean } | null;
  solid: { colour: string; amount: number } | null;
  fumes: { colour: string; amount: number } | null;
  bubbles: number;
  /** The brown ring at the join of the two layers. */
  ring: number;
  /** On the cool upper glass: drops of water, or a white sublimate. */
  deposit: "drops" | "sublimate" | null;
}

export const EMPTY: TubeLook = { level: 0, liquid: "clear", strength: 0, ppt: null, solid: null, fumes: null, bubbles: 0, ring: 0, deposit: null };

const SOLUTION: Partial<Record<Cation, { liquid: string; strength: number }>> = {
  cu2: { liquid: "cu", strength: 0.72 },
  fe2: { liquid: "fe2", strength: 0.6 },
  fe3: { liquid: "fe3", strength: 0.75 },
};
const FAINT = { liquid: "clear", strength: 0.5 };

const PPT: Record<string, string> = { "ppt-white": "white", "ppt-blue": "cu-ppt", "ppt-green": "fe2-ppt", "ppt-rust": "fe3-ppt", "ppt-cream": "agbr", "ppt-yellow": "agi", "ppt-golden": "pbi2" };
/** Gelatinous hydroxides look like jelly; lead's and calcium's, and the anion precipitates, like chalk dust. */
const GEL: ReadonlySet<Cation> = new Set(["cu2", "fe2", "fe3", "zn2", "al3"]);

const solutionOf = (salt: Salt): TubeLook => ({ ...EMPTY, level: 0.3, ...(SOLUTION[salt.cation] ?? FAINT) });
const solidOf = (salt: Salt, amount = 1): TubeLook => ({ ...EMPTY, solid: { colour: `solid-${salt.colour}`, amount } });

const RESIDUE: Record<string, string> = { white: "white", black: "black", brown: "brown", "red-brown": "fe3-ppt", "yellow-hot": "zno-hot", litharge: "pbo-hot", nothing: "white" };

/** Before a test's first step: a fresh portion of the solid or of the solution. */
export function freshTube(test: TestId, salt: Salt): TubeLook {
  if (test === "water" || test === "heat") return solidOf(salt);
  if (test === "flame") return EMPTY;
  if (test === "acid" && madeWithAcid(salt)) return solidOf(salt, 0.8);
  return solutionOf(salt);
}

function precipitate(before: TubeLook, seen: string, amount: number, gel: boolean): TubeLook {
  const colour = PPT[seen];
  if (!colour) return { ...before, level: before.level + 0.05 };
  // The coloured ion leaves the solution as it comes down, so the liquid pales.
  return { ...before, level: before.level + 0.05, strength: before.strength * 0.3, ppt: { colour, amount, kind: gel ? "gel" : "chalk" } };
}

const CLEARED: TubeLook = { ...EMPTY, level: 0.62, ...FAINT };

/** The tube once a step has finished. */
export function lookAfter(step: StepId, salt: Salt, before: TubeLook): TubeLook {
  const seen = observe(step, salt) ?? "";
  const wide = { ...before, level: Math.min(0.72, before.level + 0.27) };
  switch (step) {
    case "water.shake":
      return seen === "insoluble" ? { ...before, level: 0.42, ...FAINT, solid: { ...before.solid!, amount: 0.8 } } : { ...solutionOf(salt), level: 0.42 };
    case "water.acid":
      return { ...solutionOf(salt), level: 0.6, bubbles: 0.35 };
    case "naoh.drops":
    case "ammonia.drops":
      return precipitate(before, seen, 0.42, GEL.has(salt.cation));
    case "naoh.excess":
    case "ammonia.excess":
      if (seen === "clears") return CLEARED;
      if (seen === "clears-deep-blue") return { ...CLEARED, liquid: "cu-deep", strength: 1 };
      return seen === "stays" ? { ...wide, strength: before.strength * 0.5, ppt: { ...before.ppt!, amount: 0.72 } } : wide;
    case "naoh.warm":
      // Warming copper(II) hydroxide turns it to black copper(II) oxide.
      return salt.cation === "cu2" && before.ppt ? { ...before, ppt: { ...before.ppt, colour: "black", amount: 0.5, kind: "chalk" } } : before;
    case "acid.add":
      if (acidGas(salt)) return { ...before, level: 0.5, ...(SOLUTION[salt.cation] ?? FAINT), solid: before.solid ? { ...before.solid, amount: 0.25 } : null, bubbles: acidGas(salt) === "co2" ? 1 : 0.45 };
      return precipitate(before, seen, 0.4, false);
    case "acid.warm":
      return { ...CLEARED, level: before.level };
    case "barium.add":
    case "silver.add":
      return precipitate(before, seen, 0.4, false);
    case "barium.acid":
    case "silver.acid":
      return seen === "clears" ? { ...CLEARED, level: wide.level, bubbles: acidGas(salt) === "co2" ? 0.5 : 0.2 } : { ...wide, ppt: before.ppt };
    case "silver.ammonia":
      // The washed precipitate in fresh ammonia: all, a little or none of it goes.
      return { ...CLEARED, level: 0.4, ppt: seen === "clears" ? null : { ...before.ppt!, amount: seen === "partly" ? 0.26 : 0.4 } };
    case "iodide.add":
      if (seen === "ppt-in-brown") return { ...before, level: before.level + 0.05, liquid: "iodine", strength: 0.7, ppt: { colour: "cui", amount: 0.3, kind: "chalk" } };
      if (seen === "turns-brown") return { ...before, level: before.level + 0.05, liquid: "iodine", strength: 0.85 };
      return precipitate(before, seen, 0.4, false);
    case "iodide.warm":
      return { ...before, ppt: { colour: "pbi2", amount: 0.24, kind: "chalk", again: true } };
    case "ring.add":
      return { ...before, level: 0.62, liquid: "fe2", strength: 0.35, ring: seen === "ring" ? 1 : 0.001 };
    case "heat.strong":
      return heated(salt, seen);
    default:
      return before;
  }
}

function heated(salt: Salt, seen: string): TubeLook {
  const residue = salt.heat?.residue ?? "white";
  const solid = { colour: RESIDUE[residue], amount: residue === "nothing" ? 0.12 : 0.75 };
  const fumes: Record<string, TubeLook["fumes"]> = {
    "brown-fumes": { colour: "no2", amount: 1 },
    steamy: { colour: "steam", amount: 0.8 },
    "red-brown": { colour: "steam", amount: 0.45 },
    choking: { colour: "steam", amount: 0.12 },
  };
  const deposit = seen === "sublimes" ? "sublimate" : seen === "colour-water" || seen === "water" || seen === "red-brown" ? "drops" : null;
  return { ...EMPTY, solid, fumes: fumes[seen] ?? null, deposit };
}

/** The tube as the last of these steps left it: for the rack, and to go on from. */
export function lookNow(steps: readonly StepId[], salt: Salt): TubeLook {
  let look = freshTube(testOf(steps[0]), salt);
  for (const step of steps) look = lookAfter(step, salt, look);
  return look;
}

/** Between two looks at p (0 to 1). Solids come down late in a step and dissolve early, as they do in a tube. */
export function blend(a: TubeLook, b: TubeLook, p: number): TubeLook {
  const mix = (x: number, y: number, t = p) => x + (y - x) * t;
  const late = smooth(p, 0.35, 1);
  const fade = smooth(p, 0.15, 0.85);
  const ppt = b.ppt ?? a.ppt;
  const solid = b.solid ?? a.solid;
  const fumes = b.fumes ?? a.fumes;
  return {
    level: mix(a.level, b.level, smooth(p, 0, 0.6)),
    liquid: p > 0.45 ? b.liquid : a.level > 0 ? a.liquid : b.liquid,
    strength: a.liquid === b.liquid || a.level === 0 ? mix(a.strength, b.strength) : p > 0.45 ? b.strength * smooth(p, 0.3, 1) : a.strength * (1 - smooth(p, 0, 0.6) * 0.5),
    ppt: ppt ? { ...ppt, colour: b.ppt && a.ppt && p < 0.5 ? a.ppt.colour : ppt.colour, amount: b.ppt?.again ? (a.ppt?.amount ?? 0) * (1 - smooth(p, 0.1, 0.45)) + b.ppt.amount * smooth(p, 0.62, 1) : mix(a.ppt?.amount ?? 0, b.ppt?.amount ?? 0, b.ppt ? late : fade) } : null,
    solid: solid ? { colour: p > 0.5 || !a.solid ? solid.colour : a.solid.colour, amount: mix(a.solid?.amount ?? 0, b.solid?.amount ?? 0, fade) } : null,
    fumes: fumes ? { ...fumes, amount: mix(a.fumes?.amount ?? 0, b.fumes?.amount ?? 0, fade) } : null,
    bubbles: Math.max(a.bubbles * (1 - p), b.bubbles * smooth(p, 0.1, 0.3)),
    ring: mix(a.ring, b.ring, late),
    deposit: p > 0.6 ? b.deposit : a.deposit,
  };
}

export function smooth(p: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (p - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** Cloudiness while a precipitate is forming or dissolving: nothing at the ends, thickest in the middle. */
export function cloudAt(a: TubeLook, b: TubeLook, p: number): { colour: string; amount: number } | null {
  const ppt = b.ppt ?? a.ppt;
  const forming = !a.ppt && b.ppt;
  const going = a.ppt && !b.ppt;
  const stirred = a.ppt && b.ppt && a.level !== b.level;
  if (!ppt || (!forming && !going && !stirred)) return null;
  return { colour: (going ? a.ppt! : ppt).colour, amount: smooth(p, 0.08, 0.35) * (1 - smooth(p, 0.6, 1)) };
}
