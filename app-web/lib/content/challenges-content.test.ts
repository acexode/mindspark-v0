import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadChallenges } from "./challenges-load";
import type { Challenge, ChallengeStage } from "./challenge-schema";
import { expectedValue, within } from "@/lib/domain/challenges/numeric";
import { markChoice } from "@/lib/domain/challenges/grade";

/**
 * Every numeric answer in the written challenges, recomputed here from the scenario's own facts and tables. If a
 * writer changes a price or a length, the stage that depends on it fails until its answer is fixed too.
 */
const { challenges, errors } = loadChallenges(path.join(process.cwd(), "content"));
const byId = new Map(challenges.map((c) => [c.id, c]));

function challenge(id: string): Challenge {
  const c = byId.get(id);
  if (!c) throw new Error(`missing ${id}`);
  return c;
}
const fact = (c: Challenge, id: string): number => {
  const f = c.scenario.facts.find((x) => x.id === id);
  if (!f) throw new Error(`${c.id}: no fact ${id}`);
  return f.value;
};
const stage = (c: Challenge, id: string): ChallengeStage => c.stages.find((s) => s.id === id) as ChallengeStage;
/** The stage's key, compared with a value worked out here. */
function expectAnswer(c: Challenge, id: string, computed: number, given: "exact" | "rounded" = "exact") {
  const s = stage(c, id);
  if (s.kind !== "numeric") throw new Error(`${id} is not numeric`);
  const target = given === "exact" ? s.answer : expectedValue(s);
  expect(within(computed, target, { percent: 0.01, absolute: 1e-6 }), `${c.id} ${id}: computed ${computed}, file says ${target}`).toBe(true);
}
const ceil = Math.ceil;
const pct = (n: number) => n / 100;
const rows = (c: Challenge, table = 0) => c.scenario.tables[table].rows;
const num = (cell: string | number) => (typeof cell === "number" ? cell : Number.NaN);

describe("written challenges", () => {
  it("all load without errors: eight secondary and four university", () => {
    expect(errors).toEqual([]);
    expect(challenges.filter((c) => c.level === "sec")).toHaveLength(8);
    expect(challenges.filter((c) => c.level === "ug")).toHaveLength(4);
  });

  it("tiling a room", () => {
    const c = challenge("sec.challenge.tiling-a-room");
    const area = fact(c, "roomLength") * fact(c, "roomWidth");
    expectAnswer(c, "s1", area);
    const side = fact(c, "tileSide") / 100;
    const tiles = (fact(c, "roomLength") / side) * (fact(c, "roomWidth") / side);
    expectAnswer(c, "s2", tiles);
    expect(Math.abs(tiles - Math.round(tiles))).toBeLessThan(1e-9);
    const cartonsExact = (tiles * (1 + pct(fact(c, "wastePercent")))) / fact(c, "tilesPerCarton");
    expectAnswer(c, "s3", cartonsExact);
    expectAnswer(c, "s3", ceil(cartonsExact), "rounded");
    const tileCost = ceil(cartonsExact) * fact(c, "cartonPrice");
    expectAnswer(c, "s4", tileCost);
    expectAnswer(c, "s5", tileCost + area * fact(c, "labourRate") + fact(c, "cementAndGrout"));
    // The choice stage quotes these: 19 cartons, ₦186,200, ₦38,800 less.
    const cheapCartons = ceil(ceil(tiles * 1.2) / fact(c, "tilesPerCarton"));
    expect(cheapCartons).toBe(19);
    expect(cheapCartons * fact(c, "cheapCartonPrice")).toBe(186200);
    expect(tileCost - cheapCartons * fact(c, "cheapCartonPrice")).toBe(38800);
  });

  it("school trip budget", () => {
    const c = challenge("sec.challenge.school-trip-budget");
    const people = fact(c, "students") + fact(c, "teachers");
    expectAnswer(c, "s1", people / fact(c, "busSeats"));
    const buses = ceil(people / fact(c, "busSeats"));
    expectAnswer(c, "s1", buses, "rounded");
    const entry = fact(c, "students") * fact(c, "entryStudent") + fact(c, "teachers") * fact(c, "entryAdult");
    expectAnswer(c, "s2", entry);
    const lunch = people * fact(c, "lunchPack");
    expectAnswer(c, "s3", lunch);
    const budget = (buses * fact(c, "busHire") + entry + lunch) * (1 + pct(fact(c, "contingency")));
    expectAnswer(c, "s4", budget);
    const share = (budget - fact(c, "schoolGrant")) / fact(c, "students");
    expectAnswer(c, "s5", share);
    expectAnswer(c, "s5", ceil(share / 100) * 100, "rounded");
    // Quoted in the choice stage and its solution.
    const extra = (fact(c, "coachHire") - buses * fact(c, "busHire")) * (1 + pct(fact(c, "contingency")));
    expect(extra).toBeCloseTo(16500, 6);
    expect(extra / fact(c, "students")).toBeLessThan(400);
    expect(2 * fact(c, "busSeats")).toBeLessThan(people);
  });

  it("market stall under inflation", () => {
    const c = challenge("sec.challenge.market-stall-inflation");
    const kg = fact(c, "bagMass");
    const oldProfit = kg * fact(c, "oldPricePerKg") - fact(c, "oldBagPrice");
    expectAnswer(c, "s1", oldProfit);
    expectAnswer(c, "s2", (100 * (fact(c, "newBagPrice") - fact(c, "oldBagPrice"))) / fact(c, "oldBagPrice"));
    const samePrice = (fact(c, "newBagPrice") + oldProfit) / kg;
    expectAnswer(c, "s3", samePrice);
    const markup = oldProfit / fact(c, "oldBagPrice");
    const markupPrice = (fact(c, "newBagPrice") * (1 + markup)) / kg;
    expectAnswer(c, "s4", markupPrice);
    const s5 = stage(c, "s5");
    expect(s5.kind === "mcq" && s5.correctOptionId).toBe("c");
    expect(1 - 1 / (1 + pct(fact(c, "generalInflation")))).toBeCloseTo(0.23, 2);
    const monthly = fact(c, "bagsAtHigherPrice") * (kg * markupPrice - fact(c, "newBagPrice"));
    expectAnswer(c, "s6", monthly);
    expect(fact(c, "bagsPerMonth") * oldProfit).toBe(108000);
    expect(kg * fact(c, "oldPricePerKg") - fact(c, "newBagPrice")).toBe(-3600);
  });

  it("household solar", () => {
    const c = challenge("sec.challenge.household-solar");
    const table = rows(c).map((r) => ({ count: num(r[1]), watts: num(r[2]), hours: num(r[3]) }));
    const load = table.reduce((s, r) => s + r.count * r.watts, 0);
    expectAnswer(c, "s1", load);
    const daily = table.reduce((s, r) => s + r.count * r.watts * r.hours, 0);
    expectAnswer(c, "s2", daily);
    const s3 = stage(c, "s3");
    const needed = load * (1 + pct(fact(c, "headroom")));
    const sizes = [300, 500, 1000, 1500];
    const smallest = sizes.find((w) => w >= needed);
    expect(s3.kind === "mcq" && s3.options.find((o) => o.id === s3.correctOptionId)?.text).toBe(`${smallest} W`);
    const perPanel = fact(c, "panelRating") * fact(c, "sunHours") * pct(fact(c, "panelYield"));
    expectAnswer(c, "s4", daily / perPanel);
    expectAnswer(c, "s4", ceil(daily / perPanel), "rounded");
    const ah = fact(c, "nightUse") / pct(fact(c, "leadAcidDepth")) / fact(c, "batteryVoltage");
    expectAnswer(c, "s5", ah);
    expectAnswer(c, "s6", load / fact(c, "batteryVoltage"));
    // Quoted in the choice stage.
    expect(ceil(ah / 100) * fact(c, "leadAcidPrice")).toBe(540000);
    expect(fact(c, "leadAcidPrice") * 3 / fact(c, "leadAcidLife")).toBe(180000);
    expect(fact(c, "lithiumPrice") / fact(c, "lithiumLife")).toBe(143750);
    expect(fact(c, "lithiumPrice") - 540000).toBe(610000);
    expect(200 * fact(c, "batteryVoltage") * pct(fact(c, "lithiumDepth"))).toBeGreaterThanOrEqual(fact(c, "nightUse"));
    expect(2 * 70 * 12 * 0.5).toBeLessThan(fact(c, "nightUse"));
  });

  it("footbridge on a budget", () => {
    const c = challenge("ug.challenge.footbridge-on-a-budget");
    const area = fact(c, "gammaG") * fact(c, "deadLoad") + fact(c, "gammaQ") * fact(c, "imposedLoad");
    const deck = area * fact(c, "deckWidth");
    expectAnswer(c, "s1", deck);
    const w = deck / fact(c, "beams");
    const L = fact(c, "span");
    const M = (w * L * L) / 8;
    expectAnswer(c, "s2", M);
    expectAnswer(c, "s3", (w * L) / 2);
    const wplCm3 = (M * 1e6) / fact(c, "fy") / 1000;
    expectAnswer(c, "s4", wplCm3);
    const sections = rows(c).map((r) => ({ name: String(r[0]), mass: num(r[1]), wpl: num(r[3]) }));
    const lightest = sections.filter((s) => s.wpl >= wplCm3).sort((a, b) => a.mass - b.mass)[0];
    const s5 = stage(c, "s5");
    expect(s5.kind === "mcq" && s5.options.find((o) => o.id === s5.correctOptionId)?.text).toBe(lightest.name);
    const cost = (s: { mass: number }) => s.mass * L * fact(c, "beams") * fact(c, "steelPrice");
    expectAnswer(c, "s6", cost(lightest));
    const deep = sections.find((s) => s.name.startsWith("254"));
    expect(deep && cost(deep)).toBeCloseTo(725760, 6);
    expect(deep && cost(deep)).toBeLessThan(fact(c, "budget"));
    const small = sections.find((s) => s.name.startsWith("178"));
    expect(small && 1 - small.wpl / wplCm3).toBeCloseTo(0.23, 2);
  });

  it("results management system", () => {
    const c = challenge("ug.challenge.results-management-system");
    const perYear = fact(c, "students") * fact(c, "coursesPerSemester") * fact(c, "semestersPerYear");
    expectAnswer(c, "s2", perYear);
    expectAnswer(c, "s3", (perYear * fact(c, "yearsKept") * fact(c, "rowBytes")) / 1e6);
    const points: Record<string, number> = { A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 };
    const courses = rows(c).map((r) => ({ units: num(r[1]), grade: String(r[2]) }));
    const quality = courses.reduce((s, r) => s + r.units * points[r.grade], 0);
    const units = courses.reduce((s, r) => s + r.units, 0);
    expectAnswer(c, "s5", quality / units);
    expectAnswer(c, "s5", Math.round((100 * quality) / units) / 100, "rounded");
  });

  it("class party costs", () => {
    const c = challenge("sec.challenge.class-party-costs");
    const students = fact(c, "studentsA") + fact(c, "studentsB");
    const people = students + fact(c, "teachers");
    const rice = (people / fact(c, "ricePeople")) * fact(c, "riceKg");
    expectAnswer(c, "s1", rice);
    const crates = people / fact(c, "crateBottles");
    expectAnswer(c, "s2", crates);
    expectAnswer(c, "s2", ceil(crates), "rounded");
    const bill = rice * fact(c, "ricePrice") + fact(c, "stew") + people * fact(c, "chicken") + ceil(crates) * fact(c, "cratePrice") + fact(c, "cake");
    expectAnswer(c, "s3", bill);
    const left = bill * (1 - pct(fact(c, "ptaShare")));
    expectAnswer(c, "s4", left);
    expectAnswer(c, "s5", (left * fact(c, "studentsA")) / students);
    // Quoted in the solutions and the choice stage.
    expect(left / students).toBe(2050);
    expect(left / 2 / fact(c, "studentsA")).toBeCloseTo(1708, 0);
    expect(left / 2 / fact(c, "studentsB")).toBeCloseTo(2562.5, 1);
    expect(ceil(left / (students - 5) / 50) * 50).toBe(2350);
    const noCake = (bill - fact(c, "cake")) * (1 - pct(fact(c, "ptaShare")));
    expect(noCake).toBeCloseTo(67600, 6);
    expect(noCake / students).toBeCloseTo(1690, 6);
  });

  it("school farm plot", () => {
    const c = challenge("sec.challenge.school-farm-plot");
    const length = fact(c, "plotLength");
    const width = fact(c, "plotWidth");
    expectAnswer(c, "s1", length * width);
    const wire = 2 * (length + width) - fact(c, "gate");
    expectAnswer(c, "s2", wire);
    const fence = ceil(wire / fact(c, "rollLength")) * fact(c, "rollPrice");
    expectAnswer(c, "s3", fence);
    const stands = Math.round(width / (fact(c, "rowSpace") / 100)) * Math.round(length / (fact(c, "plantSpace") / 100));
    expectAnswer(c, "s4", stands);
    const cobs = stands * pct(fact(c, "survive"));
    expectAnswer(c, "s5", cobs * fact(c, "grain"));
    // Quoted in the choice stage: the table's prices against the season's costs.
    expect(fence + fact(c, "inputs")).toBe(108000);
    expect(cobs * 100).toBe(144000);
    expect(cobs * fact(c, "grain") * fact(c, "grainPrice")).toBeCloseTo(129600, 6);
    expect(cobs * fact(c, "grain") * 0.9 * 800).toBeCloseTo(155520, 6);
  });

  it("keke daily business", () => {
    const c = challenge("sec.challenge.keke-daily-business");
    const fuel = (fact(c, "tripKm") / fact(c, "kmPerLitre")) * fact(c, "fuelPrice");
    expectAnswer(c, "s1", fuel);
    const perTrip = fact(c, "passengers") * fact(c, "fare") - fuel;
    expectAnswer(c, "s2", perTrip);
    const fixed = fact(c, "instalment") + fact(c, "ticket") + fact(c, "upkeep");
    expectAnswer(c, "s3", fixed);
    const s4 = stage(c, "s4");
    expect(s4.kind === "mcq" && s4.options.find((o) => o.id === s4.correctOptionId)?.text).toBe(`$P = ${perTrip}n - ${fixed}$`);
    expectAnswer(c, "s5", fixed / perTrip);
    expectAnswer(c, "s5", ceil(fixed / perTrip), "rounded");
    const needed = (fact(c, "target") + fixed) / perTrip;
    expectAnswer(c, "s6", needed);
    expectAnswer(c, "s6", ceil(needed), "rounded");
    // Quoted in the choice stage.
    expect(perTrip * fact(c, "usualTrips") - fixed).toBeCloseTo(9780, 6);
    expect((2.6 * 250 - fuel) * 36 - fixed).toBeCloseTo(9852, 6);
    expect(perTrip * 55 - fixed).toBeCloseTo(16260, 6);
  });

  it("compound water tank", () => {
    const c = challenge("sec.challenge.compound-water-tank");
    const daily = fact(c, "people") * fact(c, "perPerson");
    expectAnswer(c, "s1", daily);
    const needed = daily * fact(c, "days");
    expectAnswer(c, "s2", needed);
    const s3 = stage(c, "s3");
    const smallest = [2000, 3000, 5000].find((litres) => litres >= needed);
    expect(s3.kind === "mcq" && s3.options.find((o) => o.id === s3.correctOptionId)?.text).toBe(`${smallest?.toLocaleString("en-NG")}-litre tank`);
    const volume = 3.142 * (fact(c, "diameter") / 2) ** 2 * fact(c, "height");
    expectAnswer(c, "s4", volume);
    expectAnswer(c, "s5", 3000 / fact(c, "pumpRate"));
    const kPa = (head: number) => (1000 * 10 * head) / 1000;
    expectAnswer(c, "s6", kPa(fact(c, "standHeight") - fact(c, "tapHeight")));
    // Quoted in the choice stage: prices from the table.
    const price = (row: number) => num(rows(c)[row][1]);
    expect(price(1) + price(3)).toBe(770000);
    expect(2 * price(0) + price(4)).toBe(1030000);
    expect(price(1) + price(5)).toBe(640000);
    expect(4000 / daily).toBeCloseTo(3, 0);
    expect(kPa(3 - fact(c, "tapHeight"))).toBe(20);
  });

  it("workshop year-end accounts", () => {
    const c = challenge("ug.challenge.workshop-year-end-accounts");
    const all = [...rows(c, 0), ...rows(c, 1)];
    const cell = (name: string, column: 1 | 2) => num(all.find((r) => r[0] === name)?.[column] ?? "");
    const debits = all.reduce((s, r) => s + (typeof r[1] === "number" ? r[1] : 0), 0);
    const otherCredits = all.reduce((s, r) => s + (typeof r[2] === "number" ? r[2] : 0), 0);
    const capital = debits - otherCredits;
    expectAnswer(c, "s1", capital);
    const sales = cell("Sales", 2);
    const gross = sales - (cell("Opening stock, 1 January", 1) + cell("Purchases", 1) - fact(c, "closingStock"));
    expectAnswer(c, "s2", gross);
    const equipment = cell("Equipment at cost", 1);
    const depreciation = equipment * pct(fact(c, "depRate"));
    const rent = cell("Rent", 1) - fact(c, "rentPrepaid");
    const power = cell("Electricity and diesel", 1) + fact(c, "powerOwed");
    const net = gross - cell("Wages", 1) - rent - power - depreciation;
    expectAnswer(c, "s3", net);
    const current = fact(c, "closingStock") + cell("Owed by customers", 1) + fact(c, "rentPrepaid") + cell("Bank", 1);
    const assets = equipment - cell("Accumulated depreciation, 1 January", 2) - depreciation + current;
    expectAnswer(c, "s5", assets);
    const liabilities = cell("Owed to suppliers", 2) + fact(c, "powerOwed");
    // The balance sheet balances.
    expect(capital + net - cell("Owner's drawings", 1) + liabilities).toBe(assets);
    expectAnswer(c, "s6", current / liabilities);
    expectAnswer(c, "s6", Math.round((100 * current) / liabilities) / 100, "rounded");
  });

  it("ward dose by weight", () => {
    const c = challenge("ug.challenge.ward-dose-by-weight");
    const daily = fact(c, "perKgDay") * fact(c, "weight");
    expectAnswer(c, "s1", daily);
    const dose = daily / fact(c, "doses");
    expectAnswer(c, "s2", dose);
    expect(dose).toBeLessThan(fact(c, "maxDose"));
    const drawn = dose / (fact(c, "vialMg") / fact(c, "vialMl"));
    expectAnswer(c, "s3", drawn);
    const total = dose / fact(c, "finalStrength");
    expectAnswer(c, "s4", total - drawn);
    expectAnswer(c, "s5", total / (fact(c, "minutes") / 60));
    const older = Math.min((fact(c, "perKgDay") * fact(c, "adultWeight")) / fact(c, "doses"), fact(c, "maxDose"));
    const s6 = stage(c, "s6");
    expect(s6.kind === "mcq" && s6.options.find((o) => o.id === s6.correctOptionId)?.text).toBe(`${older} mg`);
  });

  it("every choice stage gives full marks to a defensible option with its own reasons", () => {
    for (const c of challenges) {
      for (const s of c.stages) {
        if (s.kind !== "choice") continue;
        const best = s.options.filter((o) => o.score === 3);
        for (const option of best) {
          const reasons = s.reasons.filter((r) => r.supports.includes(option.id)).slice(0, s.pickReasons).map((r) => r.id);
          expect(markChoice(s, option.id, reasons, 1).ok, `${c.id} ${s.id} ${option.id}`).toBe(true);
        }
      }
    }
  });
});
