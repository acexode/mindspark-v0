/**
 * The ions a school qualitative-analysis practical asks for, and the salts the bench can put in the bottle. Pure
 * data: what each ion is, which salts exist and dissolve in water, and what each real solid looks like and does when
 * it is heated. The reactions built on it are in `reactions.ts`.
 */

export const CATIONS = ["cu2", "fe2", "fe3", "zn2", "al3", "pb2", "ca2", "nh4", "na", "k"] as const;
export const ANIONS = ["cl", "so4", "co3", "no3", "so3", "br", "i"] as const;
export type Cation = (typeof CATIONS)[number];
export type Anion = (typeof ANIONS)[number];

export interface IonInfo {
  symbol: string;
  /** The formula without its charge, for building a salt's formula. */
  core: string;
  name: string;
  charge: number;
  /** More than one atom: it takes brackets when there is more than one of it. */
  group: boolean;
}

export const ION_INFO: Readonly<Record<Cation | Anion, IonInfo>> = {
  cu2: { symbol: "Cu²⁺", core: "Cu", name: "copper(II)", charge: 2, group: false },
  fe2: { symbol: "Fe²⁺", core: "Fe", name: "iron(II)", charge: 2, group: false },
  fe3: { symbol: "Fe³⁺", core: "Fe", name: "iron(III)", charge: 3, group: false },
  zn2: { symbol: "Zn²⁺", core: "Zn", name: "zinc", charge: 2, group: false },
  al3: { symbol: "Al³⁺", core: "Al", name: "aluminium", charge: 3, group: false },
  pb2: { symbol: "Pb²⁺", core: "Pb", name: "lead(II)", charge: 2, group: false },
  ca2: { symbol: "Ca²⁺", core: "Ca", name: "calcium", charge: 2, group: false },
  nh4: { symbol: "NH₄⁺", core: "NH₄", name: "ammonium", charge: 1, group: true },
  na: { symbol: "Na⁺", core: "Na", name: "sodium", charge: 1, group: false },
  k: { symbol: "K⁺", core: "K", name: "potassium", charge: 1, group: false },
  cl: { symbol: "Cl⁻", core: "Cl", name: "chloride", charge: 1, group: false },
  so4: { symbol: "SO₄²⁻", core: "SO₄", name: "sulphate", charge: 2, group: true },
  co3: { symbol: "CO₃²⁻", core: "CO₃", name: "carbonate", charge: 2, group: true },
  no3: { symbol: "NO₃⁻", core: "NO₃", name: "nitrate", charge: 1, group: true },
  so3: { symbol: "SO₃²⁻", core: "SO₃", name: "sulphite", charge: 2, group: true },
  br: { symbol: "Br⁻", core: "Br", name: "bromide", charge: 1, group: false },
  i: { symbol: "I⁻", core: "I", name: "iodide", charge: 1, group: false },
};

export interface Pair {
  cation: Cation;
  anion: Anion;
}

/** How many of each ion make the salt neutral: Al³⁺ with SO₄²⁻ is 2 to 3. */
export function formulaCounts({ cation, anion }: Pair): { cations: number; anions: number } {
  const p = ION_INFO[cation].charge;
  const n = ION_INFO[anion].charge;
  const g = gcd(p, n);
  return { cations: n / g, anions: p / g };
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const part = (ion: IonInfo, count: number) => (count === 1 ? ion.core : `${ion.group ? `(${ion.core})` : ion.core}${SUB[count]}`);

export function formulaOf(pair: Pair, counts = formulaCounts(pair)): string {
  return part(ION_INFO[pair.cation], counts.cations) + part(ION_INFO[pair.anion], counts.anions);
}

export function saltName({ cation, anion }: Pair): string {
  return `${ION_INFO[cation].name} ${ION_INFO[anion].name}`;
}

/**
 * Iron(III) and aluminium carbonates and sulphites do not exist as stable solids: they hydrolyse as they form.
 * Copper(II) and iron(III) iodides do not either: those ions oxidise iodide to iodine.
 */
export function exists({ cation, anion }: Pair): boolean {
  if (anion === "i" && (cation === "cu2" || cation === "fe3")) return false;
  return !((cation === "fe3" || cation === "al3") && (anion === "co3" || anion === "so3"));
}

/**
 * Soluble in cold water, by the usual solubility rules: every nitrate and every sodium, potassium and ammonium salt;
 * chlorides, bromides and iodides but for lead's; sulphates but for lead's and calcium's (sparing); carbonates and sulphites only of ammonium here.
 */
export function soluble({ cation, anion }: Pair): boolean {
  if (cation === "nh4" || cation === "na" || cation === "k" || anion === "no3") return true;
  if (anion === "cl" || anion === "br" || anion === "i") return cation !== "pb2";
  if (anion === "so4") return cation !== "pb2" && cation !== "ca2";
  return false;
}

export type SolidColour = "blue" | "blue-green" | "pale-green" | "yellow-brown" | "green" | "white";
/** What the solid does when it is heated strongly, in the words of `HEAT` (reactions.ts). */
export type HeatResult = "colour-water" | "water" | "brown-fumes" | "sublimes" | "steamy" | "red-brown" | "choking" | "none";
/** How the solid that is left looks, hot and then cold. */
export type Residue = "white" | "black" | "brown" | "red-brown" | "yellow-hot" | "litharge" | "nothing";

export interface Salt extends Pair {
  id: string;
  /** The solid in the bottle, with its water of crystallisation. */
  solid: string;
  colour: SolidColour;
  texture: "crystals" | "powder";
  /** Left out for a salt whose heating is not clean enough to set at school. */
  heat?: { result: HeatResult; residue: Residue };
}

const salt = (id: string, cation: Cation, anion: Anion, solid: string, colour: SolidColour, texture: Salt["texture"], heat?: Salt["heat"]): Salt => ({ id, cation, anion, solid, colour, texture, heat });

export const SALTS: readonly Salt[] = [
  salt("copper-sulphate", "cu2", "so4", "CuSO₄·5H₂O", "blue", "crystals", { result: "colour-water", residue: "white" }),
  salt("copper-chloride", "cu2", "cl", "CuCl₂·2H₂O", "blue-green", "crystals", { result: "colour-water", residue: "brown" }),
  salt("copper-nitrate", "cu2", "no3", "Cu(NO₃)₂·3H₂O", "blue", "crystals", { result: "brown-fumes", residue: "black" }),
  salt("copper-carbonate", "cu2", "co3", "CuCO₃ (basic)", "green", "powder"),
  salt("iron-ii-sulphate", "fe2", "so4", "FeSO₄·7H₂O", "pale-green", "crystals", { result: "red-brown", residue: "red-brown" }),
  salt("iron-iii-chloride", "fe3", "cl", "FeCl₃·6H₂O", "yellow-brown", "crystals", { result: "steamy", residue: "red-brown" }),
  salt("zinc-sulphate", "zn2", "so4", "ZnSO₄·7H₂O", "white", "crystals", { result: "water", residue: "white" }),
  salt("zinc-nitrate", "zn2", "no3", "Zn(NO₃)₂·6H₂O", "white", "crystals", { result: "brown-fumes", residue: "yellow-hot" }),
  salt("zinc-carbonate", "zn2", "co3", "ZnCO₃", "white", "powder"),
  salt("aluminium-sulphate", "al3", "so4", "Al₂(SO₄)₃·16H₂O", "white", "crystals", { result: "water", residue: "white" }),
  salt("aluminium-chloride", "al3", "cl", "AlCl₃·6H₂O", "white", "crystals", { result: "steamy", residue: "white" }),
  salt("lead-nitrate", "pb2", "no3", "Pb(NO₃)₂", "white", "crystals", { result: "brown-fumes", residue: "litharge" }),
  salt("calcium-chloride", "ca2", "cl", "CaCl₂·6H₂O", "white", "crystals", { result: "water", residue: "white" }),
  salt("calcium-nitrate", "ca2", "no3", "Ca(NO₃)₂·4H₂O", "white", "crystals", { result: "brown-fumes", residue: "white" }),
  salt("calcium-carbonate", "ca2", "co3", "CaCO₃", "white", "powder"),
  salt("ammonium-chloride", "nh4", "cl", "NH₄Cl", "white", "crystals", { result: "sublimes", residue: "nothing" }),
  salt("ammonium-sulphate", "nh4", "so4", "(NH₄)₂SO₄", "white", "crystals", { result: "choking", residue: "nothing" }),
  salt("ammonium-carbonate", "nh4", "co3", "(NH₄)₂CO₃", "white", "crystals"),
  salt("ammonium-sulphite", "nh4", "so3", "(NH₄)₂SO₃·H₂O", "white", "crystals"),
  salt("sodium-chloride", "na", "cl", "NaCl", "white", "crystals"),
  salt("sodium-bromide", "na", "br", "NaBr", "white", "crystals"),
  salt("sodium-iodide", "na", "i", "NaI", "white", "crystals"),
  salt("sodium-sulphate", "na", "so4", "Na₂SO₄·10H₂O", "white", "crystals"),
  salt("sodium-carbonate", "na", "co3", "Na₂CO₃·10H₂O", "white", "crystals"),
  salt("potassium-chloride", "k", "cl", "KCl", "white", "crystals"),
  salt("potassium-bromide", "k", "br", "KBr", "white", "crystals"),
  salt("potassium-iodide", "k", "i", "KI", "white", "crystals"),
  salt("potassium-sulphate", "k", "so4", "K₂SO₄", "white", "crystals"),
  salt("potassium-carbonate", "k", "co3", "K₂CO₃", "white", "powder"),
];

export const SALT_IDS = SALTS.map((s) => s.id) as [string, ...string[]];

export function saltById(id: string): Salt | undefined {
  return SALTS.find((s) => s.id === id);
}
