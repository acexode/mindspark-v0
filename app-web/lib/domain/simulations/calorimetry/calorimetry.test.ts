import { describe, expect, it } from "vitest";
import { checkCalorimetryRow } from "./check";
import { coolingLine, readingTimes, specificHeat, waterSide, waterTemperature, type CalorimetryBench } from "./model";

const bench: CalorimetryBench = { c: 450, block: 175, water: 125, calorimeter: 60, start: 27.5, hot: 99.2, every: 0.5, last: 5 };

describe("method of mixtures", () => {
  it("gives the bank question's answer: 0.2 kg at 100 °C into 0.3 kg of water at 20 °C ending at 25 °C is 420 J/kg/K", () => {
    expect(specificHeat(25, 20, { block: 200, water: 300, calorimeter: 0, hot: 100 })).toBeCloseTo(420, 6);
  });

  it("starts at room temperature, rises to a peak within a minute or two, then cools slowly", () => {
    const t = Array.from({ length: 61 }, (_, i) => waterTemperature(i / 12, bench));
    expect(t[0]).toBe(bench.start);
    const peak = t.indexOf(Math.max(...t)) / 12;
    expect(peak).toBeGreaterThan(0.5);
    expect(peak).toBeLessThan(1.75);
    const falling = t.slice(24);
    expect(falling.every((v, i) => i === 0 || v < falling[i - 1])).toBe(true);
    // A bare calorimeter ten or so degrees above the room: a few tenths of a degree a minute.
    const perMinute = t[24] - t[36];
    expect(perMinute).toBeGreaterThan(0.2);
    expect(perMinute).toBeLessThan(1.2);
  });

  it("peaks below what a perfectly lagged calorimeter would reach, and the cooling line puts it back", () => {
    const block = (bench.block * bench.c) / 1000;
    const ideal = (block * bench.hot + waterSide(bench) * bench.start) / (block + waterSide(bench));
    const points = readingTimes(bench).map((x) => ({ x, y: waterTemperature(x, bench) }));
    const peak = Math.max(...points.map((p) => p.y));
    const back = coolingLine(points)!.intercept;
    expect(peak).toBeLessThan(ideal - 0.2);
    expect(Math.abs(back - ideal)).toBeLessThan(0.2);
    expect(Math.abs(specificHeat(peak, bench.start, bench) - 450)).toBeGreaterThan(Math.abs(specificHeat(back, bench.start, bench) - 450));
    expect(specificHeat(peak, bench.start, bench)).toBeLessThan(450);
  });

  it("only takes readings the clock and the thermometer gave", () => {
    const decimals = { time: 1, temperature: 1 };
    expect(checkCalorimetryRow(bench, 7, { time: 0, temperature: 27.5 }, decimals).temperature.ok).toBe(true);
    expect(checkCalorimetryRow(bench, 7, { time: 0, temperature: 29 }, decimals).temperature.ok).toBe(false);
    expect(checkCalorimetryRow(bench, 7, { time: 0.7, temperature: 35 }, decimals).time.ok).toBe(false);
  });
});
