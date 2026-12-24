import { describe, expect, it } from "vitest";
import { checkBridgeRow } from "./check";
import { balanceLength, balancePoint, deflection, DIVISIONS, drawUnknown, ON_ZERO, type BridgeBench } from "./model";

const bench: BridgeBench = { unknown: 3.4, known: [1, 2, 3, 4, 5, 6] };
const decimals = { known: 0, balance: 1, rest: 1, ratio: 3 };

describe("metre bridge", () => {
  it("balances where the bank's own questions say: 4 Ω and 6 Ω at 40 cm, 2 Ω and 3 Ω at 40 cm", () => {
    expect(balanceLength(4, 6)).toBeCloseTo(40, 9);
    expect(balanceLength(2, 3)).toBeCloseTo(40, 9);
    expect(balanceLength(5, 5)).toBe(50);
  });

  it("swings one way on one side of balance and the other way on the other, and rests on zero at it", () => {
    const at = balancePoint(3, bench, 7);
    expect(deflection(at, 3, bench, 7, false).divisions).toBeCloseTo(0, 9);
    expect(deflection(at + 1, 3, bench, 7, false).divisions).toBeGreaterThan(5);
    expect(deflection(at - 1, 3, bench, 7, false).divisions).toBeLessThan(-5);
  });

  it("needs the protective resistor at the ends of the wire, and needs it out to find the exact point", () => {
    const at = balancePoint(3, bench, 7);
    expect(deflection(2, 3, bench, 7, false)).toEqual({ divisions: -DIVISIONS, offScale: true });
    expect(deflection(2, 3, bench, 7, true).offScale).toBe(false);
    expect(deflection(98, 1, bench, 7, true).offScale).toBe(false);
    // A millimetre either side shows with it out, and is lost with it in.
    expect(Math.abs(deflection(at + 0.1, 3, bench, 7, false).divisions)).toBeGreaterThan(0.9);
    expect(Math.abs(deflection(at + 0.3, 3, bench, 7, true).divisions)).toBeLessThan(0.3);
  });

  it("checks a row, and says what to do about a reading that is nearly right", () => {
    const l = Number(balancePoint(3, bench, 7).toFixed(1));
    const row = { known: 3, balance: l, rest: Number((100 - l).toFixed(1)), ratio: Number((l / (100 - l)).toFixed(3)) };
    expect(Object.values(checkBridgeRow(bench, 7, row, decimals)).every((c) => c.ok)).toBe(true);
    expect(checkBridgeRow(bench, 7, { ...row, balance: Number((l + 1).toFixed(1)) }, decimals).balance.reason).toMatch(/protective resistor/);
    expect(checkBridgeRow(bench, 7, { ...row, balance: 80 }, decimals).balance.reason).toMatch(/does not balance there/);
    expect(checkBridgeRow(bench, 7, { ...row, known: 2.5 }, decimals).known.ok).toBe(false);
  });

  it("can always be balanced: the nearest millimetre rests on zero, on 2000 benches and every known resistance", () => {
    for (let seed = 1; seed <= 2000; seed += 1) {
      const drawn = { ...bench, unknown: drawUnknown({ min: 2.4, max: 4.8 }, seed) };
      for (const known of drawn.known) {
        const nearest = Math.round(balancePoint(known, drawn, seed) * 10) / 10;
        expect(Math.abs(deflection(nearest, known, drawn, seed, false).divisions), `seed ${seed}, ${known} ohms`).toBeLessThan(ON_ZERO);
        expect(Math.abs(deflection(nearest + 0.2, known, drawn, seed, false).divisions)).toBeGreaterThan(ON_ZERO);
      }
    }
  });
});
