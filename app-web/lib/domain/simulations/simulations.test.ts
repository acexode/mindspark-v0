import { describe, expect, it } from "vitest";
import { circuitState, equivalentResistance, meterReading, pickResistors, readMeters, type CircuitBench } from "./dc-circuit/model";
import { angleAt, gravityFromGradient, period, stopwatchReading, trueGradient, trueTime } from "./pendulum/model";
import { decimalsOf, hashSeed, roundToStep, seededNoise, seededUniform } from "./random";
import {
  acidConcentrationFromTitre,
  concordantTitres,
  drawConcentration,
  endpointVolume,
  flaskPhase,
  initialReading,
  runEndpoint,
  type TitrationBench,
} from "./titration/model";

describe("seeded randomness", () => {
  it("gives the same value for the same seed and key, and different values otherwise", () => {
    expect(seededUniform(42, "a")).toBe(seededUniform(42, "a"));
    expect(seededUniform(42, "a")).not.toBe(seededUniform(43, "a"));
    expect(seededUniform(42, "a")).not.toBe(seededUniform(42, "b"));
    expect(hashSeed(1, "x")).toBe(hashSeed(1, "x"));
  });

  it("keeps noise within 2.5 standard deviations and centred on zero", () => {
    const values = Array.from({ length: 2000 }, (_, i) => seededNoise(7, `k${i}`, 0.1));
    expect(Math.max(...values.map(Math.abs))).toBeLessThanOrEqual(0.25 + 1e-12);
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    expect(Math.abs(mean)).toBeLessThan(0.01);
    expect(seededNoise(7, "k", 0)).toBe(0);
  });

  it("rounds to a meter's smallest division", () => {
    expect(roundToStep(2.437, 0.05)).toBe(2.45);
    expect(roundToStep(0.4249, 0.01)).toBe(0.42);
    expect(decimalsOf(0.05)).toBe(2);
    expect(decimalsOf(1)).toBe(0);
  });
});

describe("simple pendulum", () => {
  it("matches T = 2π√(l/g) at known values", () => {
    expect(period(1, 9.81)).toBeCloseTo(2.006, 3);
    expect(period(0.25, 9.81)).toBeCloseTo(1.003, 3);
    expect(period(0, 9.81)).toBe(0);
    expect(trueTime(1, { gravity: 9.81, oscillations: 20, reactionSd: 0.1 })).toBeCloseTo(40.12, 2);
  });

  it("swings from the release angle and back in one period", () => {
    const T = period(0.6, 9.78);
    expect(angleAt(0, 0.6, 9.78, 0.1)).toBeCloseTo(0.1, 9);
    expect(angleAt(T / 2, 0.6, 9.78, 0.1)).toBeCloseTo(-0.1, 9);
    expect(angleAt(T, 0.6, 9.78, 0.1)).toBeCloseTo(0.1, 9);
  });

  it("gives a reproducible, slightly noisy stopwatch reading", () => {
    const bench = { gravity: 9.78, oscillations: 20, reactionSd: 0.12 };
    const a = stopwatchReading(0.6, bench, 99, 0);
    expect(stopwatchReading(0.6, bench, 99, 0)).toBe(a);
    expect(Math.abs(a - trueTime(0.6, bench))).toBeLessThanOrEqual(0.3 + 0.005);
    expect(stopwatchReading(0.6, bench, 99, 1)).not.toBe(a);
  });

  it("turns a gradient of T² against l into g and back", () => {
    expect(trueGradient(9.78)).toBeCloseTo(4.0367, 3);
    expect(gravityFromGradient(trueGradient(9.78))).toBeCloseTo(9.78, 9);
    expect(gravityFromGradient(0)).toBeNull();
  });
});

describe("DC circuit", () => {
  const bench: CircuitBench = {
    emf: 3,
    internalResistance: 0.4,
    arrangement: "single",
    resistors: [4.7],
    rheostatMax: 20,
    ammeter: { max: 1, step: 0.01 },
    voltmeter: { max: 3, step: 0.05 },
  };

  it("adds resistors in series and their reciprocals in parallel", () => {
    expect(equivalentResistance("single", [4.7])).toBe(4.7);
    expect(equivalentResistance("series", [4, 6])).toBe(10);
    expect(equivalentResistance("parallel", [4, 12])).toBeCloseTo(3, 9);
    expect(equivalentResistance("parallel", [6, 6, 6])).toBeCloseTo(2, 9);
    expect(equivalentResistance("series", [])).toBe(0);
  });

  it("follows Ohm's law with the rheostat and the cell's internal resistance in series", () => {
    const state = circuitState(bench, 0);
    expect(state.current).toBeCloseTo(3 / 5.1, 9);
    expect(state.pd).toBeCloseTo((3 / 5.1) * 4.7, 9);
    expect(circuitState(bench, 20).current).toBeCloseTo(3 / 25.1, 9);
    expect(circuitState(bench, 5, false)).toEqual({ current: 0, pd: 0 });
  });

  it("reads meters to their smallest division, reproducibly, never past full scale", () => {
    const reading = readMeters(bench, 8, 5);
    expect(readMeters(bench, 8, 5)).toEqual(reading);
    expect(Math.round(reading.pd / 0.05) * 0.05).toBeCloseTo(reading.pd, 9);
    expect(meterReading(5, bench.voltmeter, 1, "x")).toBeLessThanOrEqual(3);
    expect(meterReading(0, bench.ammeter, 1, "x")).toBe(0);
  });

  it("picks the resistors under test from the experiment's list", () => {
    const [r] = pickResistors([3.3, 4.7], "single", 11);
    expect([3.3, 4.7]).toContain(r);
    const pair = pickResistors([3.3, 4.7, 5.6], "parallel", 11);
    expect(pair).toHaveLength(2);
    expect(pair[0]).not.toBe(pair[1]);
  });
});

describe("titration", () => {
  const bench: TitrationBench = {
    acidConcentration: 0.1,
    baseConcentration: 0.1,
    baseVolume: 25,
    ratio: { acid: 1, base: 1 },
    indicator: "methyl-orange",
    capacity: 50,
  };

  it("finds the end point from the mole ratio", () => {
    expect(endpointVolume(bench)).toBeCloseTo(25, 9);
    expect(endpointVolume({ ...bench, acidConcentration: 0.125 })).toBeCloseTo(20, 9);
    // H₂SO₄ + 2NaOH: half as many moles of acid are needed.
    expect(endpointVolume({ ...bench, ratio: { acid: 1, base: 2 } })).toBeCloseTo(12.5, 9);
    expect(acidConcentrationFromTitre(20, bench)).toBeCloseTo(0.125, 9);
  });

  it("draws the unknown concentration and each run's start and end point from the seed", () => {
    const c = drawConcentration({ min: 0.08, max: 0.125 }, 3);
    expect(c).toBe(drawConcentration({ min: 0.08, max: 0.125 }, 3));
    expect(c).toBeGreaterThanOrEqual(0.08);
    expect(c).toBeLessThanOrEqual(0.125);
    expect(initialReading(3, 0)).toBeLessThanOrEqual(1.6);
    expect(Math.abs(runEndpoint(bench, 3, 1) - 25)).toBeLessThanOrEqual(0.1 + 1e-9);
  });

  it("changes colour only at the end point", () => {
    expect(flaskPhase(20, 25)).toBe("base");
    expect(flaskPhase(24.8, 25)).toBe("near");
    expect(flaskPhase(25, 25)).toBe("end");
    expect(flaskPhase(26, 25)).toBe("excess");
  });

  it("finds the titres that agree", () => {
    expect(concordantTitres([24.3, 24.1, 24.9])).toEqual([24.1, 24.3]);
    expect(concordantTitres([24.0, 24.5, 25.0])).toHaveLength(1);
  });
});
