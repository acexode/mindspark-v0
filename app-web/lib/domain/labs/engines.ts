import type { CircuitSetup, MeasuredEngineName, MeasuredSetup, OsmosisSetup, PendulumSetup, TitrationSetup } from "@/lib/content/lab-setups";
import { pickResistors, type CircuitBench } from "@/lib/domain/simulations/dc-circuit/model";
import { drawIsotonic, type OsmosisBench } from "@/lib/domain/simulations/osmosis/model";
import { drawFocal, type OpticsBench } from "@/lib/domain/simulations/optics/model";
import type { PendulumBench } from "@/lib/domain/simulations/pendulum/model";
import { drawSpring, type SpringBench } from "@/lib/domain/simulations/spring/model";
import { drawConcentration, type TitrationBench } from "@/lib/domain/simulations/titration/model";

/**
 * What each engine offers an experiment file: its results-table columns (measured on the bench, or worked out by
 * the student from other columns), the values the student can be asked to work out, and which of those is the
 * experiment's result. `content:validate` checks every experiment against this. An observation practical (salt
 * analysis) has no table of readings; its tests are in `lib/domain/simulations/salt-analysis/`.
 */
export interface EngineSpec {
  columns: ReadonlyArray<{ id: string; kind: "measured" | "derived"; /** The value can be below zero. */ signed?: boolean }>;
  analysis: readonly string[];
  /** The analysis id that is the experiment's answer (g, the resistance, the concentration): it must be asked. */
  result: string;
  /** Columns that may be plotted, as [x, y]; empty for an engine with no graph (titration). */
  graphs: ReadonlyArray<readonly [string, string]>;
  /** The value that, once settled, shows the best line or curve on the graph. */
  fitAfter?: string;
  /** The points lie on a curve, not a straight line. */
  curve?: boolean;
}

export const ENGINE_SPECS: Readonly<Record<MeasuredEngineName, EngineSpec>> = {
  pendulum: {
    columns: [
      { id: "length", kind: "measured" },
      { id: "time", kind: "measured" },
      { id: "period", kind: "derived" },
      { id: "periodSquared", kind: "derived" },
    ],
    analysis: ["gradient", "intercept", "gravity"],
    result: "gravity",
    graphs: [["length", "periodSquared"]],
    fitAfter: "gradient",
  },
  "dc-circuit": {
    columns: [
      { id: "current", kind: "measured" },
      { id: "pd", kind: "measured" },
    ],
    analysis: ["gradient", "resistance"],
    result: "resistance",
    graphs: [["current", "pd"]],
    fitAfter: "gradient",
  },
  titration: {
    columns: [
      { id: "final", kind: "measured" },
      { id: "initial", kind: "measured" },
      { id: "titre", kind: "derived" },
    ],
    analysis: ["meanTitre", "concentration"],
    result: "concentration",
    graphs: [],
  },
  osmosis: {
    columns: [
      { id: "concentration", kind: "measured" },
      { id: "initial", kind: "measured" },
      { id: "final", kind: "measured" },
      { id: "change", kind: "derived", signed: true },
      { id: "percent", kind: "derived", signed: true },
    ],
    analysis: ["percentRead", "isotonic"],
    result: "isotonic",
    graphs: [["concentration", "percent"]],
    fitAfter: "isotonic",
    curve: true,
  },
  optics: {
    columns: [
      { id: "u", kind: "measured" },
      { id: "v", kind: "measured" },
      { id: "inverseU", kind: "derived" },
      { id: "inverseV", kind: "derived" },
      { id: "magnification", kind: "derived" },
    ],
    analysis: ["intercept", "focalLength"],
    result: "focalLength",
    graphs: [["inverseU", "inverseV"]],
    fitAfter: "intercept",
  },
  spring: {
    columns: [
      { id: "mass", kind: "measured" },
      { id: "load", kind: "derived" },
      { id: "reading", kind: "measured" },
      { id: "extension", kind: "derived" },
    ],
    analysis: ["gradient", "springConstant", "elasticLimit"],
    result: "springConstant",
    graphs: [["extension", "load"]],
    fitAfter: "gradient",
  },
};

/** The pendulum with a set of bobs: the length stays put and the mass changes, so T is plotted against m. */
const BOB_SPEC: EngineSpec = {
  columns: [
    { id: "mass", kind: "measured" },
    { id: "time", kind: "measured" },
    { id: "period", kind: "derived" },
  ],
  analysis: ["meanPeriod", "gravity"],
  result: "gravity",
  graphs: [["mass", "period"]],
  fitAfter: "meanPeriod",
};

/** What this experiment's bench offers: its engine's spec, or the variant its setup asks for. */
export function specFor(setup: MeasuredSetup): EngineSpec {
  return setup.engine === "pendulum" && setup.bobs ? BOB_SPEC : ENGINE_SPECS[setup.engine];
}

export function isEngine(name: string): name is MeasuredEngineName {
  return Object.hasOwn(ENGINE_SPECS, name);
}

export interface RangeSetting {
  min: number;
  max: number;
  step: number;
  start: number;
}

/** The bench for one attempt: the experiment's setup with the seed's unknowns filled in. Shared by browser and server. */
export type Bench =
  | { engine: "pendulum"; bench: PendulumBench; length: RangeSetting; amplitudeDegrees: number; bobs?: number[] }
  | { engine: "dc-circuit"; bench: CircuitBench; rheostat: RangeSetting }
  | { engine: "osmosis"; bench: OsmosisBench; tissue: OsmosisSetup["tissue"]; solute: string; readAt: number }
  | { engine: "optics"; bench: OpticsBench; objectDistance: RangeSetting; screen: RangeSetting }
  | { engine: "spring"; bench: SpringBench; slot: number; slots: number }
  | { engine: "titration"; bench: TitrationBench; acid: TitrationSetup["acid"]; base: TitrationSetup["base"] };

export function benchFor(setup: MeasuredSetup, seed: number): Bench {
  switch (setup.engine) {
    case "pendulum":
      return pendulumBench(setup);
    case "dc-circuit":
      return circuitBench(setup, seed);
    case "titration":
      return titrationBench(setup, seed);
    case "spring":
      return { engine: "spring", bench: drawSpring(setup, seed), slot: setup.slot, slots: setup.slots };
    case "optics":
      return {
        engine: "optics",
        bench: { element: setup.element, focal: drawFocal(setup.focal, seed), aperture: setup.aperture, object: 2 },
        objectDistance: setup.objectDistance,
        screen: setup.screen,
      };
    case "osmosis":
      return {
        engine: "osmosis",
        bench: { concentrations: setup.concentrations, particles: setup.solute.particles, isotonic: drawIsotonic(setup.isotonic, seed), minutes: setup.minutes },
        tissue: setup.tissue,
        solute: setup.solute.name,
        readAt: setup.readAt,
      };
  }
}

function pendulumBench(setup: PendulumSetup): Bench {
  return {
    engine: "pendulum",
    bench: { gravity: setup.gravity, oscillations: setup.oscillations, reactionSd: setup.reactionSd },
    length: setup.length,
    amplitudeDegrees: setup.amplitudeDegrees,
    bobs: setup.bobs,
  };
}

function circuitBench(setup: CircuitSetup, seed: number): Bench {
  return {
    engine: "dc-circuit",
    bench: {
      emf: setup.emf,
      internalResistance: setup.internalResistance,
      arrangement: setup.arrangement,
      resistors: pickResistors(setup.resistorChoices, setup.arrangement, seed),
      rheostatMax: setup.rheostat.max,
      ammeter: setup.ammeter,
      voltmeter: setup.voltmeter,
    },
    rheostat: setup.rheostat,
  };
}

function titrationBench(setup: TitrationSetup, seed: number): Bench {
  return {
    engine: "titration",
    bench: {
      acidConcentration: drawConcentration(setup.acid.concentration, seed),
      baseConcentration: setup.base.concentration,
      baseVolume: setup.base.volume,
      ratio: setup.ratio,
      indicator: setup.indicator,
      capacity: setup.capacity,
    },
    acid: setup.acid,
    base: setup.base,
  };
}
