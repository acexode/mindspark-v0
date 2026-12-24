import type { SaltSetup } from "@/lib/content/lab-setups";
import { ANIONS, CATIONS, formulaCounts, formulaOf, ION_INFO, saltById, SALTS, type Anion, type Cation, type Salt } from "@/lib/domain/simulations/salt-analysis/ions";
import { seededUniform } from "@/lib/domain/simulations/random";
import { MAX_ANALYSIS_TRIES } from "./tries";
import { NAMING_PARTS, type NamingPart, type NamingResult } from "./types";

/** The salt in the bottle for this attempt: drawn from the experiment's list by the seed. */
export function saltFor(setup: Pick<SaltSetup, "salts">, seed: number): Salt {
  const id = setup.salts[Math.floor(seededUniform(seed, "salt") * setup.salts.length)];
  return saltById(id) ?? SALTS[0];
}

export interface NamingCheck extends NamingResult {
  reason: string;
  /** Shown once the part is settled: the ion with its name, or the salt's formula. */
  answer?: string;
}

/** "2:3" from the two steppers, or null for anything else. */
function parseCounts(value: string): { cations: number; anions: number } | null {
  const m = /^([1-9]):([1-9])$/.exec(value);
  return m ? { cations: Number(m[1]), anions: Number(m[2]) } : null;
}

export function isNamingValue(part: NamingPart, value: string): boolean {
  if (part === "cation") return CATIONS.includes(value as Cation);
  if (part === "anion") return ANIONS.includes(value as Anion);
  return parseCounts(value) !== null;
}

const ionText = (id: Cation | Anion) => `${ION_INFO[id].symbol}, ${ION_INFO[id].name}`;

/** One part of the salt's name, checked against the bottle: two tries, the second worth half, as for a worked value. */
export function checkNaming(salt: Salt, part: NamingPart, value: string, previousTries: number): NamingCheck {
  const tries = previousTries + 1;
  const counts = formulaCounts(salt);
  const right = part === "formula" ? `${counts.cations}:${counts.anions}` : salt[part];
  const ok = value === right;
  const settled = ok || tries >= MAX_ANALYSIS_TRIES;
  const answer = part === "formula" ? formulaOf(salt) : ionText(salt[part]);
  const reasons: Record<NamingPart, [string, string]> = {
    cation: [salt.cation === "na" || salt.cation === "k" ? "Your flame test points to this ion." : "Your tests with alkali point to this ion.", "Go down the Inference column. Which positive ion fits every line?"],
    anion: ["Your tests with acid, barium and silver solutions point to this ion.", "Go down the Inference column. Which negative ion fits every line?"],
    formula: ["The charges balance.", "The total positive charge must equal the total negative charge. Count them again."],
  };
  return { value, ok, tries, reason: reasons[part][ok ? 0 : 1], ...(settled ? { answer } : {}) };
}

/** Marks for naming the salt: one for each part, half for a part right on the second try. */
export function namingMarks(naming: Partial<Record<NamingPart, NamingResult>> | undefined): { earned: number; outOf: number } {
  let earned = 0;
  for (const part of NAMING_PARTS) {
    const r = naming?.[part];
    if (r?.ok) earned += r.tries <= 1 ? 1 : 0.5;
  }
  return { earned, outOf: NAMING_PARTS.length };
}

/** The formula can be asked only once both ions are settled, as it is built from them. */
export function namingOpen(naming: Partial<Record<NamingPart, NamingResult>> | undefined, part: NamingPart): boolean {
  const settled = (p: NamingPart) => {
    const r = naming?.[p];
    return Boolean(r && (r.ok || r.tries >= MAX_ANALYSIS_TRIES));
  };
  return !settled(part) && (part !== "formula" || (settled("cation") && settled("anion")));
}
