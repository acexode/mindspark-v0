import { describe, expect, it } from "vitest";
import { checkOsmosisRow } from "./check";
import { changeAt, drawIsotonic, equilibriumChange, finalMass, floppiness, FULL_GAIN, initialMass, readAt, zeroCrossing, type OsmosisBench } from "./model";

const potato: OsmosisBench = { concentrations: [0, 0.2, 0.4, 0.6, 0.8, 1], particles: 1, isotonic: 0.28, minutes: 60 };

describe("osmosis in plant tissue", () => {
  it("matches what a class finds with potato: gain in water, none near 0.3, about −30% in 1.0 mol dm⁻³ sucrose", () => {
    expect(equilibriumChange(0, potato)).toBeCloseTo(FULL_GAIN, 9);
    expect(equilibriumChange(0.28, potato)).toBeCloseTo(0, 9);
    expect(equilibriumChange(1, potato)).toBeGreaterThan(-32);
    expect(equilibriumChange(1, potato)).toBeLessThan(-28);
    const values = potato.concentrations.map((c) => equilibriumChange(c, potato));
    expect(values.every((v, i) => i === 0 || v < values[i - 1])).toBe(true);
  });

  it("gives salt about twice the effect of sugar at the same concentration", () => {
    const yam = { particles: 1.9, isotonic: 0.28 / 1.9 };
    expect(equilibriumChange(0.5 / 1.9, yam)).toBeCloseTo(equilibriumChange(0.5, potato), 6);
  });

  it("takes time, without moving the isotonic point", () => {
    expect(changeAt(0, 0, potato)).toBe(0);
    expect(changeAt(0, 60, potato)).toBeCloseTo(FULL_GAIN * 0.909, 1);
    expect(changeAt(0.28, 5, potato)).toBeCloseTo(0, 9);
  });

  it("gives each strip its own mass, the same every time, and more when it is wet", () => {
    expect(initialMass(2, 5)).toBe(initialMass(2, 5));
    expect(initialMass(2, 5)).not.toBe(initialMass(3, 5));
    expect(finalMass(0, potato, 5, false) - finalMass(0, potato, 5, true)).toBeCloseTo(0.22, 2);
    expect(floppiness(15)).toBe(0);
    expect(floppiness(-25)).toBe(1);
  });

  it("reads a crossing and a value off straight lines between points", () => {
    const points = [{ x: 0.4, y: -6 }, { x: 0, y: 16 }, { x: 0.2, y: 4 }];
    expect(zeroCrossing(points)).toBeCloseTo(0.28, 9);
    expect(readAt(points, 0.3)).toBeCloseTo(-1, 9);
    expect(zeroCrossing([{ x: 0, y: 3 }, { x: 1, y: 2 }])).toBeNull();
    expect(drawIsotonic({ min: 0.25, max: 0.34 }, 3)).toBeGreaterThanOrEqual(0.25);
  });

  it("says when a strip was weighed wet, and checks the sums with their signs", () => {
    const decimals = { initial: 2, final: 2, change: 2, percent: 1 };
    const wet = finalMass(5, potato, 5, false);
    const initial = initialMass(5, 5);
    const row = { concentration: 1, initial, final: wet, change: null, percent: null };
    expect(checkOsmosisRow(potato, 5, row, decimals).final.reason).toMatch(/still wet/);
    const final = finalMass(5, potato, 5, true);
    const change = Number((final - initial).toFixed(2));
    const checks = checkOsmosisRow(potato, 5, { concentration: 1, initial, final, change: -change, percent: (100 * change) / initial }, decimals);
    expect(checks.final.ok).toBe(true);
    expect(checks.change.ok).toBe(false);
  });
});
