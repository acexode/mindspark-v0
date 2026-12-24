import { describe, expect, it } from "vitest";
import { checkRateRow } from "./check";
import { crossGone, crossShows, dilutedConcentration, rateOf, type RateBench } from "./model";

const bench: RateBench = { stock: 0.15, total: 50, volumes: [10, 20, 30, 40, 50], constant: 3.6, unknown: 0.08 };
const decimals = { volume: 0, water: 0, concentration: 3, time: 1, rate: 1 };

describe("disappearing cross", () => {
  it("dilutes by proportion: 10 cm³ of 0.15 made up to 50 cm³ is 0.030 mol/dm³", () => {
    expect([10, 20, 30, 40, 50].map((v) => Number(dilutedConcentration(v, bench).toFixed(3)))).toEqual([0.03, 0.06, 0.09, 0.12, 0.15]);
  });

  it("takes half as long at twice the concentration, as the bank's question on it says", () => {
    const mean = (c: number) => Array.from({ length: 200 }, (_, seed) => crossGone(c, bench, seed)).reduce((a, b) => a + b, 0) / 200;
    expect(mean(0.06) / mean(0.12)).toBeCloseTo(2, 1);
    expect(mean(0.15)).toBeGreaterThan(20);
    expect(mean(0.03)).toBeLessThan(130);
  });

  it("hides the cross little by little, and all of it at the end", () => {
    expect(crossShows(0, 40)).toBe(1);
    expect(crossShows(20, 40)).toBeGreaterThan(0.6);
    expect(crossShows(38, 40)).toBeLessThan(0.1);
    expect(crossShows(40, 40)).toBe(0);
    expect(crossShows(60, 40)).toBe(0);
  });

  it("checks a row: total volume, concentration, time and 1000 ÷ t", () => {
    const time = Number(crossGone(0.09, bench, 7).toFixed(1));
    const row = { volume: 30, water: 20, concentration: 0.09, time, rate: Number(rateOf(time).toFixed(1)) };
    expect(Object.values(checkRateRow(bench, 7, row, decimals)).every((c) => c.ok)).toBe(true);
    expect(checkRateRow(bench, 7, { ...row, water: 30 }, decimals).water.reason).toMatch(/50 cm³ together/);
    expect(checkRateRow(bench, 7, { ...row, time: time - 8 }, decimals).time.reason).toMatch(/Too short/);
    expect(checkRateRow(bench, 7, { ...row, time: time + 8 }, decimals).time.reason).toMatch(/Too long/);
  });
});
