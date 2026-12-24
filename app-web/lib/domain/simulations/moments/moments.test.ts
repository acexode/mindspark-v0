import { describe, expect, it } from "vitest";
import { checkMomentsRow } from "./check";
import { balanceDistance, balanceMark, drawObject, LEVEL, massFromGradient, MAX_TILT, tilt, type MomentsBench } from "./model";

const bench: MomentsBench = { object: 50, arm: 30, masses: [40, 50, 60, 70, 80, 100] };
const decimals = { mass: 0, mark: 1, distance: 1, inverseMass: 4 };

describe("principle of moments", () => {
  it("balances 50 g at 30 cm with 100 g at 15 cm, 50 g at 30 cm and 60 g at 25 cm", () => {
    expect(balanceDistance(100, bench)).toBe(15);
    expect(balanceDistance(50, bench)).toBe(30);
    expect(balanceDistance(60, bench)).toBe(25);
    expect(massFromGradient(50 * 30, 30)).toBe(50);
  });

  it("tips towards the side with the larger moment, no further than the bench", () => {
    const mark = balanceMark(60, bench, 7);
    expect(tilt(mark, 60, bench, 7)).toBeCloseTo(0, 9);
    expect(tilt(mark + 1, 60, bench, 7)).toBeGreaterThan(0.5);
    expect(tilt(mark - 1, 60, bench, 7)).toBeLessThan(-0.5);
    expect(tilt(99, 100, bench, 7)).toBe(MAX_TILT);
  });

  it("checks a row and says which side goes down", () => {
    const mark = Number(balanceMark(60, bench, 7).toFixed(1));
    const row = { mass: 60, mark, distance: Number((mark - 50).toFixed(1)), inverseMass: 0.0167 };
    expect(Object.values(checkMomentsRow(bench, 7, row, decimals)).every((c) => c.ok)).toBe(true);
    expect(checkMomentsRow(bench, 7, { ...row, mark: mark + 2 }, decimals).mark.reason).toMatch(/right side goes down/);
    expect(checkMomentsRow(bench, 7, { ...row, distance: mark }, decimals).distance.reason).toMatch(/mark − 50/);
  });

  it("can always be balanced: at the nearest millimetre the rule is seen to be level, on 2000 benches and every mass", () => {
    for (let seed = 1; seed <= 2000; seed += 1) {
      const drawn = { ...bench, object: drawObject({ min: 44, max: 62 }, seed) };
      for (const mass of drawn.masses) {
        const nearest = Math.round(balanceMark(mass, drawn, seed) * 10) / 10;
        expect(Math.abs(tilt(nearest, mass, drawn, seed)), `seed ${seed}, ${mass} g`).toBeLessThan(LEVEL);
      }
    }
  });
});
