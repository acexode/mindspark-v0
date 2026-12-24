import type { StepId, TestId } from "./reactions";

/**
 * The words of the student's notebook: what can be written under Observation and Inference at each step, in the
 * phrases WAEC and NECO marking schemes use. The lists are the same for every salt, so they give nothing away.
 */

export interface Phrase {
  id: string;
  text: string;
}

const p = (id: string, text: string): Phrase => ({ id, text });

/** Reagents that differ between experiments: with lead salts about, chloride-free reagents keep lead chloride out of the barium test. */
export type BariumReagent = "chloride" | "nitrate";

export const TEST_WORDS: Readonly<Record<TestId, { name: string; short: string; sample: string }>> = {
  water: { name: "Distilled water", short: "Water", sample: "the solid" },
  naoh: { name: "Sodium hydroxide, NaOH(aq)", short: "NaOH", sample: "the solution" },
  ammonia: { name: "Ammonia solution, NH₃(aq)", short: "NH₃", sample: "the solution" },
  acid: { name: "Dilute hydrochloric acid, HCl(aq)", short: "Dil. HCl", sample: "the salt" },
  barium: { name: "Barium chloride, BaCl₂(aq)", short: "BaCl₂", sample: "the solution" },
  silver: { name: "Silver nitrate, AgNO₃(aq)", short: "AgNO₃", sample: "the solution" },
  iodide: { name: "Potassium iodide, KI(aq)", short: "KI", sample: "the solution" },
  ring: { name: "Brown ring test", short: "Brown ring", sample: "the solution" },
  flame: { name: "Flame test", short: "Flame", sample: "the solid" },
  heat: { name: "Heat the solid", short: "Heat", sample: "the solid" },
};

export function testName(test: TestId, barium: BariumReagent): string {
  return test === "barium" && barium === "nitrate" ? "Barium nitrate, Ba(NO₃)₂(aq)" : TEST_WORDS[test].name;
}

/** What the student does at each step: the button's words, and the Test column's. */
export function stepWords(step: StepId, barium: BariumReagent): { action: string; record: string } {
  const ba = barium === "nitrate" ? "Ba(NO₃)₂(aq)" : "BaCl₂(aq)";
  const baAcid = barium === "nitrate" ? "dilute HNO₃" : "dilute HCl";
  const words: Record<StepId, { action: string; record: string }> = {
    "water.shake": { action: "Add water and shake", record: "Salt + distilled water, shaken" },
    "water.acid": { action: "Add dilute nitric acid", record: "Solid + dilute HNO₃" },
    "naoh.drops": { action: "Add a few drops", record: "Solution + NaOH(aq), a few drops" },
    "naoh.excess": { action: "Add excess", record: "+ NaOH(aq) in excess" },
    "naoh.warm": { action: "Warm, with damp red litmus at the mouth", record: "+ gentle warming, damp red litmus at the mouth" },
    "ammonia.drops": { action: "Add a few drops", record: "Solution + NH₃(aq), a few drops" },
    "ammonia.excess": { action: "Add excess", record: "+ NH₃(aq) in excess" },
    "acid.add": { action: "Add dilute HCl", record: "Salt + dilute HCl" },
    "acid.warm": { action: "Warm the tube gently", record: "+ gentle warming" },
    "acid.limewater": { action: "Pass the gas into lime water", record: "Gas passed into lime water" },
    "acid.dichromate": { action: "Hold dichromate paper in the gas", record: "Gas + paper soaked in acidified K₂Cr₂O₇" },
    "barium.add": { action: `Add ${ba}`, record: `Solution + ${ba}` },
    "barium.acid": { action: `Add excess ${baAcid}`, record: `+ ${baAcid} in excess` },
    "silver.add": { action: "Add AgNO₃(aq)", record: "Solution + AgNO₃(aq)" },
    "silver.acid": { action: "Add dilute nitric acid", record: "+ dilute HNO₃" },
    "silver.ammonia": { action: "Filter, wash, add excess ammonia", record: "Washed precipitate + NH₃(aq) in excess" },
    "iodide.add": { action: "Add a few drops of KI(aq)", record: "Solution + KI(aq), a few drops" },
    "iodide.warm": { action: "Heat the tube, then let it cool", record: "+ heating, then cooling" },
    "ring.add": { action: "Add FeSO₄, then conc. H₂SO₄ down the side", record: "Solution + fresh FeSO₄(aq), then conc. H₂SO₄ down the side" },
    "flame.hold": { action: "Hold the salt in the flame", record: "Salt on a clean nichrome wire, in a blue flame" },
    "heat.strong": { action: "Heat strongly", record: "Solid heated strongly in a dry tube" },
    "heat.litmus": { action: "Hold damp litmus papers at the mouth", record: "Damp litmus papers at the mouth" },
    "heat.splint": { action: "Put in a glowing splint", record: "Glowing splint in the gas" },
  };
  return words[step];
}

const STAYS = p("stays", "The precipitate does not dissolve");
const CLEARS = p("clears", "The precipitate dissolves to a colourless solution");
const NONE = p("ppt-none", "No precipitate");
const STILL = p("still-none", "Still no precipitate");
const WHITE = p("ppt-white", "White precipitate");
const RED_SAME = p("litmus-same", "No gas that changes the litmus");

export const OBSERVATIONS: Readonly<Record<StepId, readonly Phrase[]>> = {
  "water.shake": [
    p("dissolves-clear", "Dissolves to a colourless solution"), p("dissolves-blue", "Dissolves to a blue solution"),
    p("dissolves-green", "Dissolves to a pale green solution"), p("dissolves-yellow", "Dissolves to a yellow-brown solution"),
    p("insoluble", "Does not dissolve"),
  ],
  "water.acid": [
    p("fizzes-clear", "Fizzes and dissolves to a colourless solution"), p("fizzes-blue", "Fizzes and dissolves to a blue solution"),
    p("fizzes-green", "Fizzes and dissolves to a pale green solution"), p("not-dissolved", "Does not dissolve"),
  ],
  "naoh.drops": [WHITE, p("ppt-blue", "Blue precipitate"), p("ppt-green", "Dirty green precipitate"), p("ppt-rust", "Reddish-brown precipitate"), NONE],
  "naoh.excess": [CLEARS, p("clears-deep-blue", "The precipitate dissolves to a deep blue solution"), STAYS, STILL],
  "naoh.warm": [p("litmus-blue", "Choking gas that turns damp red litmus blue"), p("gas-bleaches", "Gas that bleaches the litmus"), RED_SAME],
  "ammonia.drops": [WHITE, p("ppt-blue", "Pale blue precipitate"), p("ppt-green", "Dirty green precipitate"), p("ppt-rust", "Reddish-brown precipitate"), NONE],
  "ammonia.excess": [CLEARS, p("clears-deep-blue", "The precipitate dissolves to a deep blue solution"), STAYS, STILL],
  "acid.add": [p("fizz", "Effervescence: a colourless gas with no smell"), p("sulphur-smell", "Colourless gas with a choking smell, like burning sulphur"), WHITE, p("no-change", "No visible change")],
  "acid.warm": [p("ppt-clears-hot", "The precipitate dissolves in the hot liquid"), p("ppt-stays-hot", "The precipitate does not dissolve")],
  "acid.limewater": [p("milky", "The lime water turns milky"), p("limewater-same", "The lime water stays clear")],
  "acid.dichromate": [p("dichromate-green", "The paper turns from orange to green"), p("dichromate-same", "The paper stays orange")],
  "barium.add": [WHITE, NONE],
  "barium.acid": [STAYS, p("clears", "The precipitate dissolves")],
  "silver.add": [WHITE, p("ppt-cream", "Cream precipitate"), p("ppt-yellow", "Pale yellow precipitate"), NONE],
  "silver.acid": [STAYS, p("clears", "The precipitate dissolves")],
  "silver.ammonia": [p("clears", "The precipitate dissolves"), p("partly", "Only a little of the precipitate dissolves"), STAYS],
  "iodide.add": [WHITE, p("ppt-golden", "Bright yellow precipitate"), p("ppt-in-brown", "Off-white precipitate in a brown liquid"), p("turns-brown", "Brown liquid, no precipitate"), NONE],
  "iodide.warm": [p("golden-crystals", "The precipitate dissolves when hot; golden crystals form as it cools"), p("ppt-stays-hot", "The precipitate does not dissolve")],
  "ring.add": [p("ring", "A brown ring where the two liquids meet"), p("no-ring", "No brown ring")],
  "flame.hold": [p("flame-green", "Blue-green flame"), p("flame-brick", "Brick-red flame"), p("flame-pale", "Pale blue-white flame"), p("flame-yellow", "Golden-yellow flame"), p("flame-lilac", "Lilac flame"), p("flame-none", "No special colour")],
  "heat.strong": [
    p("colour-water", "Crystals change colour; colourless drops on the cool part of the tube"), p("water", "Colourless drops on the cool part; a white solid is left"),
    p("brown-fumes", "Brown fumes"), p("sublimes", "The solid vanishes and collects again, white, on the cool part"),
    p("steamy", "Steamy fumes at the mouth of the tube"), p("red-brown", "Green crystals turn reddish-brown, with choking fumes"),
    p("choking", "The solid breaks up; a colourless, choking gas, no brown fumes"),
  ],
  "heat.litmus": [p("litmus-to-blue", "Red litmus turns blue"), p("litmus-to-red", "Blue litmus turns red"), p("litmus-same", "No change to either paper")],
  "heat.splint": [p("relights", "The glowing splint bursts into flame"), p("goes-out", "The splint does not relight")],
};

const CU = p("cu", "Cu²⁺ present");
const FE2 = p("fe2", "Fe²⁺ present");
const FE3 = p("fe3", "Fe³⁺ present");
// The id is older than the sodium and potassium salts, and saved notebooks carry it.
const NO_METAL = p("nh4-maybe", "NH₄⁺, Na⁺ or K⁺ may be present");
const CA_OR_NONE = p("ca-nh4", "Ca²⁺, NH₄⁺, Na⁺ or K⁺ may be present");
const CO3 = p("co3", "CO₃²⁻ present: the gas is CO₂");
const SO3 = p("so3", "SO₃²⁻ present: the gas is SO₂");

export const INFERENCES: Readonly<Record<StepId, readonly Phrase[]>> = {
  "water.shake": [
    p("cu", "Soluble salt; Cu²⁺ may be present"), p("fe2", "Soluble salt; Fe²⁺ may be present"), p("fe3", "Soluble salt; Fe³⁺ may be present"),
    p("no-colour", "Soluble salt; Cu²⁺, Fe²⁺ and Fe³⁺ absent"), p("insoluble", "Insoluble salt; CO₃²⁻ may be present"),
  ],
  "water.acid": [
    p("co3-clear", "CO₃²⁻ may be present; Cu²⁺ and Fe²⁺ absent"), p("co3-cu", "CO₃²⁻ and Cu²⁺ may be present"), p("co3-fe2", "CO₃²⁻ and Fe²⁺ may be present"), p("not-co3", "CO₃²⁻ absent"),
  ],
  "naoh.drops": [p("zn-al-pb-ca", "Zn²⁺, Al³⁺, Pb²⁺ or Ca²⁺ present"), CU, FE2, FE3, NO_METAL],
  "naoh.excess": [p("zn-al-pb", "Zn²⁺, Al³⁺ or Pb²⁺ present"), p("ca", "Ca²⁺ present"), CU, FE2, FE3, NO_METAL],
  "naoh.warm": [p("nh4", "NH₄⁺ present: the gas is ammonia"), p("no-nh4", "NH₄⁺ absent")],
  "ammonia.drops": [p("zn-al-pb", "Zn²⁺, Al³⁺ or Pb²⁺ present"), CU, FE2, FE3, CA_OR_NONE],
  "ammonia.excess": [p("zn", "Zn²⁺ present"), p("al-pb", "Al³⁺ or Pb²⁺ present"), p("cu", "Cu²⁺ confirmed"), FE2, FE3, CA_OR_NONE],
  "acid.add": [p("co3", "CO₃²⁻ may be present"), p("so3", "SO₃²⁻ may be present"), p("pb", "Pb²⁺ may be present"), p("none", "CO₃²⁻, SO₃²⁻ and Pb²⁺ absent")],
  "acid.warm": [p("pb", "Pb²⁺ present: lead chloride dissolves in hot water"), p("al", "Al³⁺ present")],
  "acid.limewater": [CO3, p("co3-so3", "The gas could be CO₂ or SO₂: test further"), p("not-co3", "CO₃²⁻ absent")],
  "acid.dichromate": [SO3, p("not-so3", "SO₃²⁻ absent: the gas is not SO₂")],
  "barium.add": [p("so4-so3-co3", "SO₄²⁻, SO₃²⁻ or CO₃²⁻ present"), p("no-so4", "SO₄²⁻ absent"), p("cl", "Cl⁻ present")],
  "barium.acid": [p("so4", "SO₄²⁻ confirmed"), p("so3-co3", "SO₃²⁻ or CO₃²⁻ present"), p("cl", "Cl⁻ confirmed")],
  "silver.add": [p("cl-so3-co3", "Cl⁻, SO₃²⁻ or CO₃²⁻ present"), p("br", "Br⁻ present"), p("i", "I⁻ present"), p("no-cl", "Cl⁻, Br⁻ and I⁻ absent"), p("so4", "SO₄²⁻ present")],
  "silver.acid": [p("cl", "Cl⁻ present"), p("br", "Br⁻ present"), p("i", "I⁻ present"), p("so3-co3", "SO₃²⁻ or CO₃²⁻ present"), p("no3", "NO₃⁻ present")],
  "silver.ammonia": [p("cl", "Cl⁻ confirmed"), p("br-i", "Br⁻ or I⁻ present"), p("br", "Br⁻ confirmed"), p("i", "I⁻ confirmed")],
  "iodide.add": [p("pb", "Pb²⁺ present"), CU, FE3, p("zn-al", "Zn²⁺ or Al³⁺ present"), p("no-pb", "Pb²⁺, Cu²⁺ and Fe³⁺ absent")],
  "iodide.warm": [p("pb", "Pb²⁺ confirmed: the solid is lead(II) iodide"), p("al", "Al³⁺ present")],
  "ring.add": [p("no3", "NO₃⁻ confirmed"), p("no-no3", "NO₃⁻ absent")],
  "flame.hold": [CU, p("ca", "Ca²⁺ present"), p("pb", "Pb²⁺ may be present"), p("na", "Na⁺ present"), p("k", "K⁺ present"), p("no-flame", "Cu²⁺, Ca²⁺, Na⁺ and K⁺ absent")],
  "heat.strong": [
    p("hydrated", "Hydrated salt: the drops are water of crystallisation"), p("no3", "NO₃⁻ present: the brown gas is NO₂"),
    p("nh4", "NH₄⁺ may be present"), p("cl-hydrated", "Cl⁻ may be present: the fumes are hydrogen chloride"), p("fe2", "Fe²⁺ may be present: iron(III) oxide is left"),
  ],
  "heat.litmus": [p("basic", "Alkaline gas: ammonia, so NH₄⁺ present"), p("acidic", "Acidic gas"), p("neutral", "No acidic or alkaline gas")],
  "heat.splint": [p("oxygen", "Oxygen is given off"), p("no-oxygen", "No oxygen given off")],
};

export function phraseText(list: readonly Phrase[], id: string): string {
  return list.find((x) => x.id === id)?.text ?? "";
}
