import type { MeasuredSetup, MeasurementLab } from "./lab-schema";
import { C_WATER, COOLING_FROM, readingTimes } from "@/lib/domain/simulations/calorimetry/model";
import { circuitState, equivalentResistance } from "@/lib/domain/simulations/dc-circuit/model";
import { balanceLength } from "@/lib/domain/simulations/metre-bridge/model";
import { LAST_MARK, PIVOT_MARK } from "@/lib/domain/simulations/moments/model";
import { imageDistance } from "@/lib/domain/simulations/optics/model";
import { extension } from "@/lib/domain/simulations/spring/model";
import { endpointVolume } from "@/lib/domain/simulations/titration/model";

/** The bench must be able to show what the experiment asks for. */
export function benchIssues(lab: MeasurementLab): string[] {
  const setup = lab.setup;
  if (setup.engine === "dc-circuit") {
    const issues: string[] = [];
    for (const r of setup.resistorChoices) {
      const bench = { ...setup, resistors: setup.arrangement === "single" ? [r] : [r, r], rheostatMax: setup.rheostat.max };
      const top = circuitState(bench, setup.rheostat.min);
      if (top.current > setup.ammeter.max) issues.push(`setup: with R = ${r} Ω the current (${top.current.toFixed(2)} A) goes off the ammeter's scale`);
      if (top.pd > setup.voltmeter.max) issues.push(`setup: with R = ${r} Ω the p.d. (${top.pd.toFixed(2)} V) goes off the voltmeter's scale`);
      if (equivalentResistance(setup.arrangement, bench.resistors) <= 0) issues.push("setup: resistances must be positive");
    }
    return issues;
  }
  if (setup.engine === "spring") {
    const issues: string[] = [];
    const top = (setup.slot * setup.slots * setup.gravity) / 1000;
    // The rule is 50 cm long and the unloaded pointer stands at up to 13 cm.
    const lowest = 13 + extension(top, { k: setup.k.min, zero: 0, limit: setup.limit?.min ?? null, gravity: setup.gravity });
    if (setup.k.min >= setup.k.max) issues.push("setup: k min must be below max");
    if (lowest > 48) issues.push(`setup: fully loaded, the weakest spring's pointer reaches ${lowest.toFixed(1)} cm, off the rule`);
    if (setup.unload && setup.limit) issues.push("setup: a spring taken past its elastic limit does not come back, so leave out unload");
    if (setup.unload) issues.push(...rowPerSetting(lab.table.rows, setup.slots + 1, "load"));
    const asked = lab.analysis.some((a) => a.id === "elasticLimit");
    if (asked !== Boolean(setup.limit)) issues.push("analysis: ask for elasticLimit when, and only when, the setup has a limit");
    if (setup.limit && setup.limit.max > top * 0.8) issues.push("setup: the elastic limit must be passed with a few masses still to add");
    return issues;
  }
  if (setup.engine === "optics") {
    const issues: string[] = [];
    if (setup.focal.min >= setup.focal.max) issues.push("setup: focal min must be below max");
    // With the longest focal length and the nearest object the image is farthest away; it must still reach the screen.
    const farthest = imageDistance(setup.objectDistance.min, setup.focal.max);
    if (farthest === null || farthest > setup.screen.max) issues.push(`setup: at u = ${setup.objectDistance.min} cm the image can fall ${farthest === null ? "nowhere real" : `${farthest.toFixed(1)} cm away`}, off the end of the bench`);
    const nearest = imageDistance(setup.objectDistance.max, setup.focal.min);
    if (nearest !== null && nearest < setup.screen.min) issues.push("setup: the screen cannot come near enough for the farthest object");
    return issues;
  }
  if (setup.engine === "osmosis") {
    const issues: string[] = [];
    const { concentrations: c, isotonic } = setup;
    if (c[0] !== 0 || c.some((v, i) => i > 0 && v <= c[i - 1])) issues.push("setup: concentrations must start at 0 (distilled water) and rise");
    if (isotonic.min >= isotonic.max) issues.push("setup: isotonic min must be below max");
    // At least two solutions on the strong side, so the curve crosses zero well inside the graph.
    if (isotonic.max >= c[c.length - 2]) issues.push("setup: the isotonic point must fall well inside the solutions laid out");
    if (setup.readAt >= c[c.length - 1] || c.includes(setup.readAt)) issues.push("setup: readAt must lie between two of the solutions");
    if (lab.table.rows.max !== c.length || lab.table.rows.min !== c.length) issues.push("table: give one row for each solution (rows.min and rows.max)");
    return issues;
  }
  if (setup.engine === "titration") {
    const issues: string[] = [];
    if (setup.acid.concentration.min >= setup.acid.concentration.max) issues.push("setup: acid concentration min must be below max");
    const largest = endpointVolume({ acidConcentration: setup.acid.concentration.min, baseConcentration: setup.base.concentration, baseVolume: setup.base.volume, ratio: setup.ratio });
    // Each run starts up to 1.6 cm³ down the scale and a rough run may overshoot by a few cm³.
    if (largest + 1.6 + 3 > setup.capacity) issues.push(`setup: the largest titre (${largest.toFixed(2)} cm³) does not fit in a ${setup.capacity} cm³ burette with room to spare`);
    if (largest < 10) issues.push(`setup: titres under 10 cm³ are too small to measure well (${largest.toFixed(2)} cm³)`);
    return issues;
  }
  if (setup.engine === "metre-bridge") return bridgeIssues(setup, lab.table.rows);
  if (setup.engine === "moments") return momentsIssues(setup, lab.table.rows);
  if (setup.engine === "calorimetry") return calorimetryIssues(setup, lab.table.rows);
  if (setup.engine === "reaction-rate") return rateIssues(setup, lab.table.rows);
  return [];
}

type Rows = MeasurementLab["table"]["rows"];
type SetupOf<E extends MeasuredSetup["engine"]> = Extract<MeasuredSetup, { engine: E }>;

/** The bench writes each setting's readings in that setting's own row, so the table needs a row for each. */
const rowPerSetting = (rows: Rows, count: number, what: string): string[] => (rows.max === count ? [] : [`table: give one row for each ${what} (rows.max ${count})`]);

function bridgeIssues(setup: SetupOf<"metre-bridge">, rows: Rows): string[] {
  const issues = rowPerSetting(rows, setup.known.length, "known resistance");
  // Near either end a small error in l is a large one in the ratio, and the copper strips' own resistance tells.
  const lowest = balanceLength(setup.known[0], setup.unknown.max);
  const highest = balanceLength(setup.known.at(-1)!, setup.unknown.min);
  if (lowest < 12 || highest > 85) issues.push(`setup: balance points must lie between 12 and 85 cm; they run from ${lowest.toFixed(1)} to ${highest.toFixed(1)}`);
  return issues;
}

function momentsIssues(setup: SetupOf<"moments">, rows: Rows): string[] {
  const issues = rowPerSetting(rows, setup.masses.length, "mass");
  const furthest = PIVOT_MARK + (setup.object.max * setup.arm) / setup.masses[0];
  const nearest = (setup.object.min * setup.arm) / setup.masses.at(-1)!;
  if (furthest > LAST_MARK - 1) issues.push(`setup: the lightest mass would have to hang at ${furthest.toFixed(1)} cm, off the end of the rule`);
  if (nearest < 5) issues.push(`setup: the heaviest mass would balance only ${nearest.toFixed(1)} cm from the knife edge, too near to measure well`);
  return issues;
}

function calorimetryIssues(setup: SetupOf<"calorimetry">, rows: Rows): string[] {
  const count = readingTimes(setup).length;
  const issues = rowPerSetting(rows, count, "reading time");
  if (rows.min !== rows.max) issues.push("table: every reading time is needed (rows.min and rows.max)");
  if (setup.last < COOLING_FROM + 2) issues.push("setup: go on reading for at least two minutes after the peak, to have a cooling line");
  // Enough rise to measure to a tenth of a degree, with the lightest block of the poorest metal in the most water.
  const rise = 72 / (1 + (setup.water.max * C_WATER) / (setup.block.min * Math.min(...setup.metals)));
  if (rise < 5) issues.push(`setup: the water would warm by only ${rise.toFixed(1)} °C; use a heavier block or less water`);
  return issues;
}

function rateIssues(setup: SetupOf<"reaction-rate">, rows: Rows): string[] {
  const issues = rowPerSetting(rows, setup.volumes.length, "volume");
  if (setup.volumes.at(-1)! > setup.total) issues.push("setup: a volume is larger than the total");
  // Na₂S₂O₃ + 2HCl: the acid must be in excess in every mixture, or its concentration would matter too.
  const thiosulphate = (setup.stock * setup.volumes.at(-1)!) / 1000;
  const acid = (setup.acid.volume * setup.acid.concentration) / 1000;
  if (acid <= 2 * thiosulphate) issues.push(`setup: the acid (${acid} mol) is not in excess of the strongest thiosulphate (${thiosulphate} mol needs ${2 * thiosulphate})`);
  const strongest = (setup.stock * setup.volumes.at(-1)!) / setup.total;
  const weakest = (setup.stock * setup.volumes[0]) / setup.total;
  if (setup.constant.min / strongest < 15) issues.push("setup: the strongest mixture hides the cross too soon to time well");
  if (setup.constant.max / weakest > 180) issues.push("setup: the weakest mixture takes more than three minutes");
  if (setup.unknown.min <= weakest || setup.unknown.max >= strongest) issues.push("setup: the unlabelled solution must fall inside the range of the graph");
  return issues;
}
