import { roundToStep, seededNoise, seededUniform } from "../random";

/**
 * A DC circuit on the bench: a cell (or cells) with a little internal resistance, a key, a rheostat, an ammeter in
 * series and a voltmeter across the resistor under test. Moving the rheostat's slider changes the current; Ohm's law
 * says V = IR for the resistor, so V against I is a straight line through the origin whose gradient is R.
 *
 * Meters are ideal apart from their reading: each is read to its smallest division, with a small seeded wobble
 * (parallax, a needle that never quite settles), so two students never copy the same table.
 */

export type Arrangement = "single" | "series" | "parallel";

export interface Meter {
  /** Full-scale reading. */
  max: number;
  /** Smallest division a careful student reads to. */
  step: number;
}

export interface CircuitBench {
  emf: number;
  internalResistance: number;
  arrangement: Arrangement;
  /** The resistor(s) under test, in ohms. One for "single", two otherwise. */
  resistors: number[];
  rheostatMax: number;
  ammeter: Meter;
  voltmeter: Meter;
}

/** Resistance of the resistors under test, as one: in series they add; in parallel their reciprocals add. */
export function equivalentResistance(arrangement: Arrangement, resistors: readonly number[]): number {
  const positive = resistors.filter((r) => r > 0);
  if (positive.length === 0) return 0;
  if (arrangement === "single") return positive[0];
  if (arrangement === "series") return positive.reduce((sum, r) => sum + r, 0);
  return 1 / positive.reduce((sum, r) => sum + 1 / r, 0);
}

export interface CircuitState {
  /** Current through the circuit, amperes. Zero with the key open. */
  current: number;
  /** Potential difference across the resistor(s) under test, volts. */
  pd: number;
}

/** The true current and p.d. with the rheostat at `rheostat` ohms. */
export function circuitState(bench: CircuitBench, rheostat: number, closed = true): CircuitState {
  if (!closed) return { current: 0, pd: 0 };
  const load = equivalentResistance(bench.arrangement, bench.resistors);
  const total = load + Math.max(0, Math.min(bench.rheostatMax, rheostat)) + bench.internalResistance;
  const current = total > 0 ? bench.emf / total : 0;
  return { current, pd: current * load };
}

/** A meter's reading of a true value: a little seeded wobble, then read to its smallest division, never past full scale. */
export function meterReading(value: number, meter: Meter, seed: number, key: string): number {
  if (value <= 0) return 0;
  const wobble = seededNoise(seed, key, meter.step * 0.35);
  return roundToStep(Math.min(meter.max, Math.max(0, value + wobble)), meter.step);
}

export interface MeterReadings {
  current: number;
  pd: number;
}

/** What the two meters show with the rheostat at this setting (settings are keyed to 0.1 Ω). */
export function readMeters(bench: CircuitBench, rheostat: number, seed: number, closed = true): MeterReadings {
  const state = circuitState(bench, rheostat, closed);
  const at = Math.round(rheostat * 10);
  return {
    current: meterReading(state.current, bench.ammeter, seed, `ammeter:${at}`),
    pd: meterReading(state.pd, bench.voltmeter, seed, `voltmeter:${at}`),
  };
}

/**
 * The resistor(s) for this attempt, picked from the experiment's list of plausible values: one for a single
 * resistor, two different ones otherwise. The student finds the resistance; the list keeps it a real-looking value.
 */
export function pickResistors(choices: readonly number[], arrangement: Arrangement, seed: number): number[] {
  if (choices.length === 0) return [];
  const first = Math.floor(seededUniform(seed, "resistor:0") * choices.length);
  if (arrangement === "single" || choices.length === 1) return [choices[first]];
  const rest = choices.filter((_, i) => i !== first);
  return [choices[first], rest[Math.floor(seededUniform(seed, "resistor:1") * rest.length)]];
}
