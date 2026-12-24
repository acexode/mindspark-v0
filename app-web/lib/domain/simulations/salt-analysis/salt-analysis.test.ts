import { describe, expect, it } from "vitest";
import type { SaltSetup } from "@/lib/content/lab-setups";
import type { TestRecord } from "@/lib/domain/labs/types";
import { checkNotebook, cleanRecords } from "./check";
import { ANIONS, CATIONS, exists, formulaOf, ION_INFO, SALTS, saltById, soluble, type Cation } from "./ions";
import { acceptedInferences, candidates } from "./key";
import { blocked, observe, STEP_IDS, stepsOf, type StepId } from "./reactions";
import { everyStep, saltSetupIssues } from "./setup-check";
import { INFERENCES, OBSERVATIONS } from "./words";

const at = (cation: Cation, step: StepId) => observe(step, { cation, anion: "no3" });

describe("ions and formulas", () => {
  it.each([
    ["al3", "so4", "Al₂(SO₄)₃"], ["nh4", "so4", "(NH₄)₂SO₄"], ["pb2", "no3", "Pb(NO₃)₂"], ["fe3", "cl", "FeCl₃"],
    ["cu2", "co3", "CuCO₃"], ["nh4", "cl", "NH₄Cl"], ["fe3", "so4", "Fe₂(SO₄)₃"], ["ca2", "cl", "CaCl₂"], ["nh4", "co3", "(NH₄)₂CO₃"],
  ] as const)("%s with %s is %s", (cation, anion, formula) => expect(formulaOf({ cation, anion })).toBe(formula));

  it("follows the solubility rules", () => {
    expect(ANIONS.every((anion) => soluble({ cation: "nh4", anion }))).toBe(true);
    expect(CATIONS.every((cation) => soluble({ cation, anion: "no3" }))).toBe(true);
    for (const pair of [["pb2", "cl"], ["pb2", "so4"], ["ca2", "so4"], ["zn2", "co3"], ["ca2", "so3"]] as const) expect(soluble({ cation: pair[0], anion: pair[1] })).toBe(false);
  });
});

describe("the standard table of tests for positive ions", () => {
  // [ion, NaOH drops, NaOH excess, NH3 drops, NH3 excess], as in any WAEC/NECO qualitative-analysis table.
  it.each([
    ["cu2", "ppt-blue", "stays", "ppt-blue", "clears-deep-blue"],
    ["fe2", "ppt-green", "stays", "ppt-green", "stays"],
    ["fe3", "ppt-rust", "stays", "ppt-rust", "stays"],
    ["zn2", "ppt-white", "clears", "ppt-white", "clears"],
    ["al3", "ppt-white", "clears", "ppt-white", "stays"],
    ["pb2", "ppt-white", "clears", "ppt-white", "stays"],
    ["ca2", "ppt-white", "stays", "ppt-none", "still-none"],
    ["nh4", "ppt-none", "still-none", "ppt-none", "still-none"],
    ["na", "ppt-none", "still-none", "ppt-none", "still-none"],
    ["k", "ppt-none", "still-none", "ppt-none", "still-none"],
  ] as const)("%s", (ion, a, b, c, d) => {
    expect([at(ion, "naoh.drops"), at(ion, "naoh.excess"), at(ion, "ammonia.drops"), at(ion, "ammonia.excess")]).toEqual([a, b, c, d]);
  });

  it("tells lead from aluminium with dilute hydrochloric acid, and finds ammonium by warming", () => {
    expect(at("pb2", "acid.add")).toBe("ppt-white");
    expect(at("pb2", "acid.warm")).toBe("ppt-clears-hot");
    expect(at("al3", "acid.add")).toBe("no-change");
    expect(at("nh4", "naoh.warm")).toBe("litmus-blue");
    expect(at("zn2", "naoh.warm")).toBe("litmus-same");
  });

  it("gives the flame colours", () => {
    expect((["cu2", "ca2", "pb2", "zn2", "na", "k", "nh4"] as const).map((c) => at(c, "flame.hold"))).toEqual(["flame-green", "flame-brick", "flame-pale", "flame-none", "flame-yellow", "flame-lilac", "flame-none"]);
  });
});

describe("negative ions", () => {
  const nh4 = (anion: (typeof ANIONS)[number], step: StepId) => observe(step, { cation: "nh4", anion });
  it.each([
    ["cl", "no-change", "ppt-none", null, "ppt-white", "stays", "no-ring"],
    ["so4", "no-change", "ppt-white", "stays", "ppt-none", null, "no-ring"],
    ["co3", "fizz", "ppt-white", "clears", "ppt-white", "clears", "no-ring"],
    ["so3", "sulphur-smell", "ppt-white", "clears", "ppt-white", "clears", "no-ring"],
    ["no3", "no-change", "ppt-none", null, "ppt-none", null, "ring"],
  ] as const)("%s", (anion, ...expected) => {
    expect((["acid.add", "barium.add", "barium.acid", "silver.add", "silver.acid", "ring.add"] as const).map((s) => nh4(anion, s))).toEqual(expected);
  });

  it.each([
    ["cl", "ppt-white", "stays", "clears"],
    ["br", "ppt-cream", "stays", "partly"],
    ["i", "ppt-yellow", "stays", "stays"],
  ] as const)("tells the halides apart with silver nitrate, nitric acid and ammonia: %s", (anion, ...expected) => {
    for (const cation of ["na", "k"] as const) expect((["silver.add", "silver.acid", "silver.ammonia"] as const).map((s) => observe(s, { cation, anion }))).toEqual(expected);
  });

  it("finds lead with potassium iodide: golden, gone when hot, crystals when cold", () => {
    expect(CATIONS.map((c) => at(c, "iodide.add"))).toEqual(["ppt-in-brown", "ppt-none", "turns-brown", "ppt-none", "ppt-none", "ppt-golden", "ppt-none", "ppt-none", "ppt-none", "ppt-none"]);
    expect(at("pb2", "iodide.warm")).toBe("golden-crystals");
    expect(acceptedInferences("iodide.add", saltById("lead-nitrate")!)).toEqual(["pb"]);
    expect(candidates(saltById("lead-nitrate")!, ["water.shake", "iodide.add"]).cations).toEqual(["pb2"]);
  });

  it("tells sulphur dioxide from carbon dioxide with dichromate paper, not with lime water", () => {
    expect(nh4("so3", "acid.limewater")).toBe(nh4("co3", "acid.limewater"));
    expect(nh4("so3", "acid.dichromate")).toBe("dichromate-green");
    expect(nh4("co3", "acid.dichromate")).toBe("dichromate-same");
  });

  it("knows a solution made with nitric acid has lost its carbonate and gained nitrate", () => {
    const chalk = saltById("calcium-carbonate")!;
    expect(observe("water.shake", chalk)).toBe("insoluble");
    expect(observe("barium.add", chalk)).toBe("ppt-none");
    const done = new Set<StepId>(["water.shake", "water.acid"]);
    expect(blocked("ring.add", chalk, done)).toMatch(/nitric acid/);
    expect(blocked("naoh.drops", chalk, new Set(["water.shake"]))).toMatch(/Dissolve the solid/);
  });
});

describe("the marking key agrees with the chemistry", () => {
  const NAMES: Record<string, string> = { zn: "zn2", al: "al3", pb: "pb2", ca: "ca2", cu: "cu2", fe2: "fe2", fe3: "fe3", nh4: "nh4", na: "na", k: "k" };
  /** Two ids older than the sodium and potassium salts, whose words name those ions too. */
  const SAYS: Record<string, string> = { "nh4-maybe": "nh4-na-k", "ca-nh4": "ca-nh4-na-k" };
  it("has one observation and at least one accepted inference, both on the lists, for every step of every salt", () => {
    for (const salt of SALTS) for (const step of STEP_IDS) {
      const seen = observe(step, salt);
      if (seen === null) continue;
      expect(OBSERVATIONS[step].map((o) => o.id), `${salt.id} ${step}`).toContain(seen);
      const accepted = acceptedInferences(step, salt);
      expect(accepted.length, `${salt.id} ${step}`).toBeGreaterThan(0);
      for (const id of accepted) expect(INFERENCES[step].map((o) => o.id), `${salt.id} ${step}`).toContain(id);
    }
  });

  it("names exactly the positive ions that fit, for each alkali step", () => {
    for (const cation of CATIONS) for (const [test, steps] of [["naoh", ["naoh.drops", "naoh.excess"]], ["ammonia", ["ammonia.drops", "ammonia.excess"]]] as const) {
      steps.forEach((step, i) => {
        const sample = { cation, anion: "no3" as const };
        const fits = candidates(sample, steps.slice(0, i + 1)).cations;
        const id = acceptedInferences(step, sample)[0];
        const named = (SAYS[id] ?? id).split("-").map((x) => NAMES[x]);
        expect([...named].sort(), `${test} ${step} ${cation}`).toEqual([...fits].sort());
      });
    }
  });

  it("never offers the same wording twice at a step", () => {
    for (const step of STEP_IDS) for (const list of [OBSERVATIONS[step], INFERENCES[step]]) expect(new Set(list.map((x) => x.text)).size).toBe(list.length);
  });
});

const TESTS = ["water", "naoh", "ammonia", "acid", "barium", "silver", "iodide", "ring", "flame"] as const;
const write = (saltId: string, steps?: StepId[]): TestRecord[] => {
  const salt = saltById(saltId)!;
  return (steps ?? everyStep(salt, TESTS)).map((step) => ({ step, observation: observe(step, salt), inference: acceptedInferences(step, salt)[0] ?? null }));
};

describe("the notebook", () => {
  it("is complete for every salt when a thorough student writes down what they saw", () => {
    for (const salt of SALTS) {
      const check = checkNotebook(salt, write(salt.id));
      expect(check.problems, salt.id).toEqual([]);
      expect(check.complete, salt.id).toBe(true);
      expect(check.ok).toBe(check.total);
    }
  });

  it("is not finished with sodium or potassium until the flame has been seen", () => {
    const steps: StepId[] = ["water.shake", "naoh.drops", "naoh.excess", "naoh.warm", "silver.add", "silver.acid"];
    const before = checkNotebook(saltById("potassium-iodide")!, write("potassium-iodide", steps));
    expect(before.complete).toBe(false);
    expect(before.problems.join(" ")).toMatch(/More than one positive ion/);
    expect(checkNotebook(saltById("potassium-iodide")!, write("potassium-iodide", [...steps, "flame.hold"])).complete).toBe(true);
  });

  it("wants the ions separated, and shown directly", () => {
    const alum = saltById("aluminium-sulphate")!;
    const some = checkNotebook(alum, write("aluminium-sulphate", ["water.shake", "naoh.drops", "naoh.excess", "ammonia.drops", "ammonia.excess", "barium.add", "barium.acid"]));
    expect(some.complete).toBe(false);
    expect(some.problems).toEqual(["More than one positive ion still fits what you have seen (2 do). Another test will separate them."]);
    const zinc = saltById("zinc-nitrate")!;
    const ruledOut = checkNotebook(zinc, write("zinc-nitrate", ["water.shake", "ammonia.drops", "ammonia.excess", "barium.add", "silver.add"]));
    expect(ruledOut.problems.join(" ")).toMatch(/shows it directly/);
  });

  it("gives half for a cell put right after a check, and never says the answer", () => {
    const zinc = saltById("zinc-sulphate")!;
    const good = write("zinc-sulphate", ["water.shake", "naoh.drops"]);
    const bad = [good[0], { ...good[1], inference: "cu" }];
    const first = checkNotebook(zinc, bad);
    expect(first.ok).toBe(3);
    expect(first.rows[1].cells.inference.ok).toBe(false);
    expect(first.rows[1].cells.inference.reason).not.toMatch(/Zn|zinc/);
    expect(checkNotebook(zinc, good, first.missed).ok).toBe(3.5);
  });

  it("explains an inference that is too narrow or too wide", () => {
    const lead = saltById("lead-nitrate")!;
    const rows = write("lead-nitrate", ["naoh.drops", "naoh.excess"]);
    expect(checkNotebook(lead, [{ ...rows[1], inference: "ca" }]).rows[0].cells.inference.reason).toMatch(/does not show that/);
    const ammonia = write("lead-nitrate", ["ammonia.drops"])[0];
    expect(checkNotebook(lead, [{ ...ammonia, inference: "ca-nh4" }]).rows[0].ok).toBe(false);
    const acid = write("ammonium-carbonate", ["silver.acid"])[0];
    expect(checkNotebook(saltById("ammonium-carbonate")!, [{ ...acid, observation: "stays" }]).rows[0].cells.observation.reason).not.toMatch(/dissolve/);
  });

  it("cleans what the browser sends", () => {
    expect(cleanRecords([{ step: "naoh.drops", observation: "ppt-white", inference: "evil" }, { step: "nope" }, null, { step: "water.shake" }])).toEqual([
      { step: "water.shake", observation: null, inference: null },
      { step: "naoh.drops", observation: "ppt-white", inference: null },
    ]);
    expect(cleanRecords("x")).toEqual([]);
  });
});

describe("offering steps", () => {
  it("opens the next step only when the tube shows there is something to do", () => {
    const zinc = saltById("zinc-sulphate")!;
    expect(stepsOf("silver", zinc, new Set(["water.shake"]))).toEqual(["silver.add"]);
    expect(stepsOf("silver", zinc, new Set(["water.shake", "silver.add"]))).toEqual(["silver.add"]);
    expect(stepsOf("barium", zinc, new Set(["water.shake", "barium.add"]))).toEqual(["barium.add", "barium.acid"]);
  });
});

describe("setup checks", () => {
  it("catches a lead salt with barium chloride, a sulphite with nitric acid, and tests that cannot decide", () => {
    const base = { engine: "salt-analysis" as const, bottle: "X", tests: [...TESTS] as SaltSetup["tests"], salts: ["zinc-sulphate", "lead-nitrate", "calcium-chloride", "ammonium-chloride"] };
    expect(saltSetupIssues({ ...base, barium: "chloride" }).join()).toMatch(/use barium nitrate/);
    expect(saltSetupIssues({ ...base, barium: "nitrate" })).toEqual([]);
    expect(saltSetupIssues({ ...base, salts: ["ammonium-sulphite"], barium: "nitrate" }).join()).toMatch(/sulphite use barium chloride/);
    expect(saltSetupIssues({ ...base, barium: "nitrate", tests: ["water", "naoh", "barium", "silver"] }).join("\n")).toMatch(/cannot name zinc sulphate/);
  });

  it("keeps the ring test away from bromides and iodides", () => {
    const setup = { engine: "salt-analysis" as const, bottle: "W", salts: ["sodium-bromide", "potassium-iodide", "sodium-chloride", "potassium-sulphate"], barium: "chloride" as const };
    const tests = ["water", "naoh", "acid", "barium", "silver", "flame"] as SaltSetup["tests"];
    expect(saltSetupIssues({ ...setup, tests })).toEqual([]);
    expect(saltSetupIssues({ ...setup, tests: [...tests, "ring"] }).join()).toMatch(/leave out the ring test/);
    expect(saltSetupIssues({ ...setup, tests: tests.filter((t) => t !== "flame") }).join()).toMatch(/cannot name/);
  });

  it("has every pair of ions either real or left out", () => {
    for (const s of SALTS) expect(exists(s), s.id).toBe(true);
    expect(ION_INFO.so3.name).toBe("sulphite");
  });
});
