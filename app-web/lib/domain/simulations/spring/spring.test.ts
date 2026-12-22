import { describe, expect, it } from "vitest";
import { checkSpringRow } from "./check";
import { drawSpring, extension, load, pointer, readingFrom, settling, type SpringBench } from "./model";

const spring: SpringBench = { k: 25, zero: 10, limit: null, gravity: 9.8 };
const weak: SpringBench = { k: 40, zero: 10, limit: 6, gravity: 9.8 };

describe("loaded spring", () => {
  it("obeys Hooke's law: 0.5 kg on a 25 N/m spring stretches it 19.6 cm, and half of that gives half", () => {
    expect(load(500, spring)).toBeCloseTo(4.9, 9);
    expect(extension(4.9, spring)).toBeCloseTo(19.6, 9);
    expect(extension(2.45, spring)).toBeCloseTo(9.8, 9);
  });

  it("stretches more than in proportion past the elastic limit, and stays stretched", () => {
    expect(extension(6, weak)).toBeCloseTo(15, 9);
    expect(extension(8, weak)).toBeGreaterThan(20 + 2);
    expect(extension(0, weak)).toBe(0);
    expect(extension(0, weak, 8)).toBeGreaterThan(1);
    expect(extension(0, weak, 6)).toBe(0);
  });

  it("reads true with the eye level, high from below and low from above the rule's zero side", () => {
    expect(readingFrom(20, 20)).toBe(20);
    expect(readingFrom(10, 20)).toBeCloseTo(20.4, 9);
    expect(readingFrom(30, 20)).toBeCloseTo(19.6, 9);
  });

  it("settles on the new reading", () => {
    expect(settling(0, 10, 14, 100, 25)).toBeCloseTo(10, 9);
    expect(settling(2.6, 10, 14, 100, 25)).toBeCloseTo(14, 1);
  });

  it("draws the spring from the seed and checks a row against it", () => {
    const setup = { k: { min: 24, max: 34 }, gravity: 9.8 };
    expect(drawSpring(setup, 9)).toEqual(drawSpring(setup, 9));
    const zero = { mass: 0, load: 0, reading: readingFrom(10, pointer(0, spring, 3)), extension: 0 };
    const at = readingFrom(18, pointer(200, spring, 3));
    const row = { mass: 200, load: 1.96, reading: at, extension: Number((at - zero.reading).toFixed(1)) };
    const decimals = { mass: 0, load: 2, reading: 1, extension: 1 };
    const cells = checkSpringRow(spring, 3, [0, 100, 200], row, [zero, row], decimals);
    expect(Object.values(cells).every((c) => c.ok)).toBe(true);
    const slanted = checkSpringRow(spring, 3, [0, 100, 200], { ...row, reading: at + 0.5 }, [zero, row], decimals);
    expect(slanted.reading.reason).toMatch(/eye level/);
    expect(checkSpringRow(spring, 3, [0, 100, 200], row, [row], decimals).extension.reason).toMatch(/no load first/);
  });
});
