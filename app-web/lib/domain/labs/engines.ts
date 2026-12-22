import type { CircuitSetup, LabEngineName, LabSetup, PendulumSetup, TitrationSetup } from "@/lib/content/lab-schema";
import { pickResistors, type CircuitBench } from "@/lib/domain/simulations/dc-circuit/model";
import type { PendulumBench } from "@/lib/domain/simulations/pendulum/model";
import { drawConcentration, type TitrationBench } from "@/lib/domain/simulations/titration/model";

/**
 * What each engine offers an experiment file: its results-table columns (measured on the bench, or worked out by
 * the student from other columns), the values the student can be asked to work out, and which of those is the
 * experiment's result. `content:validate` checks every experiment against this.
 */
export interface EngineSpec {
  columns: ReadonlyArray<{ id: string; kind: "measured" | "derived" }>;
  analysis: readonly string[];
  /** The analysis id that is the experiment's answer (g, the resistance, the concentration): it must be asked. */
  result: string;
  /** Columns that may be plotted, as [x, y]; empty for an engine with no graph (titration). */
  graphs: ReadonlyArray<readonly [string, string]>;
}

export const ENGINE_SPECS: Readonly<Record<LabEngineName, EngineSpec>> = {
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
  },
  "dc-circuit": {
    columns: [
      { id: "current", kind: "measured" },
      { id: "pd", kind: "measured" },
    ],
    analysis: ["gradient", "resistance"],
    result: "resistance",
    graphs: [["current", "pd"]],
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
};

export function isEngine(name: string): name is LabEngineName {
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
  | { engine: "pendulum"; bench: PendulumBench; length: RangeSetting; amplitudeDegrees: number }
  | { engine: "dc-circuit"; bench: CircuitBench; rheostat: RangeSetting }
  | { engine: "titration"; bench: TitrationBench; acid: TitrationSetup["acid"]; base: TitrationSetup["base"] };

export function benchFor(setup: LabSetup, seed: number): Bench {
  switch (setup.engine) {
    case "pendulum":
      return pendulumBench(setup);
    case "dc-circuit":
      return circuitBench(setup, seed);
    case "titration":
      return titrationBench(setup, seed);
  }
}

function pendulumBench(setup: PendulumSetup): Bench {
  return {
    engine: "pendulum",
    bench: { gravity: setup.gravity, oscillations: setup.oscillations, reactionSd: setup.reactionSd },
    length: setup.length,
    amplitudeDegrees: setup.amplitudeDegrees,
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
