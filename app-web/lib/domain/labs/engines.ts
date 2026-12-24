import type { CircuitSetup, MeasuredSetup, OsmosisSetup, PendulumSetup, TitrationSetup } from "@/lib/content/lab-setups";
import { pickResistors, type CircuitBench } from "@/lib/domain/simulations/dc-circuit/model";
import { drawCalorimetry, type CalorimetryBench } from "@/lib/domain/simulations/calorimetry/model";
import { drawUnknown, type BridgeBench } from "@/lib/domain/simulations/metre-bridge/model";
import { drawObject, type MomentsBench } from "@/lib/domain/simulations/moments/model";
import { drawIsotonic, type OsmosisBench } from "@/lib/domain/simulations/osmosis/model";
import { drawFocal, type OpticsBench } from "@/lib/domain/simulations/optics/model";
import type { PendulumBench } from "@/lib/domain/simulations/pendulum/model";
import { drawRate, type RateBench } from "@/lib/domain/simulations/reaction-rate/model";
import { drawSpring, type SpringBench } from "@/lib/domain/simulations/spring/model";
import { drawConcentration, type TitrationBench } from "@/lib/domain/simulations/titration/model";

export { ENGINE_SPECS, isEngine, specFor, type EngineSpec } from "./engine-specs";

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
  | { engine: "spring"; bench: SpringBench; slot: number; slots: number; unload: boolean }
  | { engine: "metre-bridge"; bench: BridgeBench; jockey: RangeSetting }
  | { engine: "moments"; bench: MomentsBench }
  | { engine: "calorimetry"; bench: CalorimetryBench }
  | { engine: "reaction-rate"; bench: RateBench; /** cm³ of acid. */ acid: number }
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
      return { engine: "spring", bench: drawSpring(setup, seed), slot: setup.slot, slots: setup.slots, unload: Boolean(setup.unload) };
    case "metre-bridge":
      return { engine: "metre-bridge", bench: { unknown: drawUnknown(setup.unknown, seed), known: setup.known }, jockey: { min: 2, max: 98, step: 0.1, start: 50 } };
    case "moments":
      return { engine: "moments", bench: { object: drawObject(setup.object, seed), arm: setup.arm, masses: setup.masses } };
    case "calorimetry":
      return { engine: "calorimetry", bench: drawCalorimetry(setup, seed) };
    case "reaction-rate":
      return { engine: "reaction-rate", bench: drawRate(setup, seed), acid: setup.acid.volume };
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
        bench: { concentrations: setup.concentrations, particles: setup.solute.particles, isotonic: drawIsotonic(setup.isotonic, seed), minutes: setup.minutes, stripLength: setup.stripLength },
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
