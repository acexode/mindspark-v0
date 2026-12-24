import type { MeasuredEngineName, MeasuredSetup } from "@/lib/content/lab-setups";
import { COOLING_FROM } from "@/lib/domain/simulations/calorimetry/model";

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
  /** The line of best fit uses only the points from this x on, and is drawn back to the axis (a cooling line). */
  lineFrom?: number;
  /** The readings are far from zero, so the y axis starts near the lowest of them, as it would on graph paper. */
  freeY?: boolean;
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
  "metre-bridge": {
    columns: [
      { id: "known", kind: "measured" },
      { id: "balance", kind: "measured" },
      { id: "rest", kind: "derived" },
      { id: "ratio", kind: "derived" },
    ],
    analysis: ["gradient", "resistance"],
    result: "resistance",
    graphs: [["known", "ratio"]],
    fitAfter: "gradient",
  },
  moments: {
    columns: [
      { id: "mass", kind: "measured" },
      { id: "mark", kind: "measured" },
      { id: "distance", kind: "derived" },
      { id: "inverseMass", kind: "derived" },
    ],
    analysis: ["gradient", "objectMass"],
    result: "objectMass",
    graphs: [["inverseMass", "distance"]],
    fitAfter: "gradient",
  },
  calorimetry: {
    columns: [
      { id: "time", kind: "measured" },
      { id: "temperature", kind: "measured" },
    ],
    analysis: ["corrected", "heatGained", "specificHeat"],
    result: "specificHeat",
    graphs: [["time", "temperature"]],
    fitAfter: "corrected",
    lineFrom: COOLING_FROM,
    freeY: true,
  },
  "reaction-rate": {
    columns: [
      { id: "volume", kind: "measured" },
      { id: "water", kind: "measured" },
      { id: "concentration", kind: "derived" },
      { id: "time", kind: "measured" },
      { id: "rate", kind: "derived" },
    ],
    analysis: ["gradient", "unknown"],
    result: "unknown",
    graphs: [["concentration", "rate"]],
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

/** The spring read twice at each load, going up and coming down, with the mean of the two. */
const UNLOAD_SPEC: EngineSpec = {
  ...ENGINE_SPECS.spring,
  columns: [
    { id: "mass", kind: "measured" },
    { id: "load", kind: "derived" },
    { id: "reading", kind: "measured" },
    { id: "unloading", kind: "measured" },
    { id: "mean", kind: "derived" },
    { id: "extension", kind: "derived" },
  ],
};

/** Osmosis with each strip measured with a rule as well as weighed. */
const LENGTH_SPEC: EngineSpec = {
  ...ENGINE_SPECS.osmosis,
  columns: [...ENGINE_SPECS.osmosis.columns, { id: "length", kind: "measured" }, { id: "stretch", kind: "derived", signed: true }],
};

/** What this experiment's bench offers: its engine's spec, or the variant its setup asks for. */
export function specFor(setup: MeasuredSetup): EngineSpec {
  if (setup.engine === "pendulum" && setup.bobs) return BOB_SPEC;
  if (setup.engine === "spring" && setup.unload) return UNLOAD_SPEC;
  if (setup.engine === "osmosis" && setup.stripLength) return LENGTH_SPEC;
  return ENGINE_SPECS[setup.engine];
}

export function isEngine(name: string): name is MeasuredEngineName {
  return Object.hasOwn(ENGINE_SPECS, name);
}
