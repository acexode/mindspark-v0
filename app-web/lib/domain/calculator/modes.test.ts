import { describe, expect, it } from "vitest";
import { BASE_START, changeBase, inBase, pressBase, workOut, type BaseSum } from "./bases";
import { convert, CONVERTERS, converterOf, howTo, type ConverterId } from "./convert";
import { away, between, gapInWords } from "./dates";
import { entryValue, pressEntry, showEntry } from "./entry";
import { show } from "./format";
import { axisStep, curveOf, fit, pointsOf, pointWords, type Curve } from "./graph";
import { int } from "./operate";
import { readDatum, summarise } from "./statistics";
import type { Token } from "./types";
import { modeOf, openIn } from "./modes";

const typed = (keys: string[]) => keys.reduce(pressEntry, "");
describe("one number", () => {
  it("is typed key by key", () => {
    expect(typed(["0", "0", "7", ".", "5", ".", "0"])).toBe("7.50");
    expect(typed(["."])).toBe("0.");
    expect(showEntry(typed([..."1234567", "negate"]))).toBe("−1,234,567");
    expect(entryValue("-")).toBeNull();
    expect(entryValue("-2.5")?.n).toBe(-2.5);
  });
});

describe("converting", () => {
  const go = (id: ConverterId, n: string, from: string, to: string) => {
    const s = show(convert(converterOf(id)!, entryValue(n)!, from, to));
    return s.exp === null ? s.text : `${s.text}e${s.exp}`;
  };
  it.each([
    ["length", "2.5", "km", "m", "2,500"], ["length", "1", "mi", "km", "1.609344"], ["area", "3", "m2", "cm2", "30,000"], ["area", "1", "ha", "m2", "10,000"],
    ["volume", "2", "l", "cm3", "2,000"], ["volume", "1", "m3", "l", "1,000"], ["mass", "1", "lb", "g", "453.59237"], ["time", "1.5", "h", "min", "90"],
    ["speed", "72", "kmh", "ms", "20"], ["speed", "1", "kn", "kmh", "1.852"], ["pressure", "760", "mmHg", "Pa", "101,325"], ["energy", "1", "kWh", "MJ", "3.6"],
    ["energy", "1", "eV", "J", "1.602176634e-19"], ["power", "2", "kW", "W", "2,000"], ["angle", "180", "deg", "rad", "3.141592654"], ["angle", "1", "deg", "arcmin", "60"],
    ["data", "1", "GiB", "MiB", "1,024"], ["data", "1", "B", "bit", "8"],
    ["temperature", "100", "C", "F", "212"], ["temperature", "-40", "F", "C", "−40"], ["temperature", "27", "C", "K", "300.15"], ["temperature", "0", "K", "F", "−459.67"],
  ] as Array<[ConverterId, string, string, string, string]>)("%s: %s %s to %s", (id, n, from, to, out) => expect(go(id, n, from, to)).toBe(out));

  it("comes back to where it started, for every pair of units", () => {
    for (const c of CONVERTERS)
      for (const a of c.units) for (const b of c.units) expect(convert(c, convert(c, int(7), a.id, b.id), b.id, a.id).n).toBeCloseTo(7, 9);
  });
  it("opens with two of its own units", () => {
    for (const c of CONVERTERS) expect(c.units.filter((u) => u.id === c.from || u.id === c.to)).toHaveLength(2);
  });
  it("says the plainer step by hand", () => {
    expect(howTo(converterOf("length")!, "km", "m")).toBe("Multiply by 1,000.");
    expect(howTo(converterOf("length")!, "m", "km")).toBe("Divide by 1,000.");
    expect(howTo(converterOf("speed")!, "kmh", "ms")).toBe("Divide by 3.6.");
    expect(howTo(converterOf("speed")!, "ms", "kmh")).toBe("Multiply by 3.6.");
    expect(howTo(converterOf("mass")!, "g", "g")).toBe("The two units are the same.");
  });
});

describe("number bases", () => {
  const sum = (base: number, ...keys: string[]): BaseSum => keys.reduce(pressBase, { ...BASE_START, base });
  const out = (s: BaseSum) => inBase(workOut(s).value, s.base);
  it("adds, takes away and multiplies in the base", () => {
    expect(out(sum(2, ..."1011", "+", ..."110"))).toBe("10001");
    expect(out(sum(5, ..."43", "×", "2"))).toBe("141");
    expect(out(sum(8, "7", "−", "1", "0"))).toBe("−1");
    expect(out(sum(16, "F", "F", "+", "1"))).toBe("100");
    expect(out(sum(10, "2", "+", "3", "×", "4"))).toBe("14");
  });
  it("gives a remainder for one division, and no wrong answer for a longer sum", () => {
    expect(workOut(sum(10, "7", "÷", "2"))).toEqual({ value: BigInt(3), remainder: BigInt(1) });
    expect(() => workOut(sum(10, "7", "÷", "2", "×", "2"))).toThrow(/does not divide exactly/);
    expect(() => workOut(sum(10, "7", "÷", "0"))).toThrow("You can't divide by 0.");
    expect(out(sum(10, ..."17", "mod", "5"))).toBe("2");
  });
  it("joins bits: and before xor before or", () => {
    expect(out(sum(2, ..."1100", "and", ..."1010"))).toBe("1000");
    expect(out(sum(2, ..."1100", "or", ..."1010"))).toBe("1110");
    expect(out(sum(2, ..."1100", "xor", ..."1010"))).toBe("110");
    expect(out(sum(2, "1", "or", "1", "and", "0"))).toBe("1");
  });
  it("takes no digit the base does not have, and keeps the value when the base changes", () => {
    expect(sum(2, "1", "2", "A").tokens).toEqual(["1"]);
    expect(changeBase(sum(10, ..."255", "+", "1"), 16).tokens).toEqual(["F", "F", "+", "1"]);
  });
  it("carries on from the answer after =", () => {
    expect(out(sum(2, "1", "1", "equals", "+", "1"))).toBe("100");
    expect(sum(2, "1", "1", "equals", "1").tokens).toEqual(["1"]);
  });
});

describe("statistics", () => {
  const of = (...texts: string[]) => summarise(texts.map((x, id) => ({ id, ...readDatum(x)! })))!;
  it("summarises a list", () => {
    const s = of("2", "4", "4", "4", "5", "5", "7", "9");
    expect([s.n, s.sum.n, s.mean.n, s.median.n, s.range.n, s.variance.n, s.deviation.n]).toEqual([8, 40, 5, 4.5, 7, 4, 2]);
    expect(s.modes.map((m) => m.n)).toEqual([4]);
    expect(s.sampleDeviation!.n).toBeCloseTo(2.13809, 5);
  });
  it("reads a frequency table", () => {
    const s = of("1×3", "2×5", "3×2");
    expect([s.n, s.mean.n, s.median.n, s.modes[0]!.n]).toEqual([10, 1.9, 2, 2]);
    expect(readDatum("4×0")).toBeNull();
    expect(readDatum("4×")).toBeNull();
  });
  it("has no mode when nothing comes more often, and two when two do", () => {
    expect(of("1", "2", "3").modes).toEqual([]);
    expect(of("1", "1", "2", "2", "3").modes.map((m) => m.n)).toEqual([1, 2]);
    expect(of("6").sampleDeviation).toBeNull();
  });
});

describe("dates", () => {
  it("counts days, months and years, whichever comes first", () => {
    expect(between("2024-02-28", "2024-03-01")).toEqual({ days: 2, years: 0, months: 0, rest: 2 });
    expect(gapInWords(between("2027-05-04", "2026-12-24")!)).toBe("4 months and 10 days");
    expect(gapInWords(between("2026-01-31", "2026-02-28")!)).toBe("1 month");
    expect(gapInWords(between("2026-01-01", "2026-01-01")!)).toBe("The same day");
    expect(between("", "2026-01-01")).toBeNull();
    expect(between("2026-02-30", "2026-03-01")).toBeNull();
  });
  it("goes forward and back, stopping at a short month's end", () => {
    expect(away("2026-01-31", { months: 1, days: 0 })).toBe("2026-02-28");
    expect(away("2026-12-24", { months: 0, days: 100 })).toBe("2027-04-03");
    expect(away("2024-03-31", { months: -1, days: -1 })).toBe("2024-02-28");
  });
});

describe("graphs", () => {
  const curve = (...tokens: Token[]) => {
    const c = curveOf(tokens, "deg");
    if (!c || !("curve" in c)) throw new Error("no curve");
    return c.curve;
  };
  const parabola: Curve = curve("x", "²", "−", "x", "−", "6");
  it("reads a rule as it is written", () => {
    expect(curve("2", "x", "+", "1")(3)).toBe(7);
    expect(curve("2", "x", "²")(3)).toBe(18);
    expect(curve("1", "÷", "x")(0)).toBeNaN();
    expect(curve("√", "x")(-1)).toBeNaN();
    expect(curve("sin", "x")(30)).toBeCloseTo(0.5);
  });
  it("tells a rule still being typed from one that is wrong", () => {
    const half = curveOf(["x", "+"], "deg");
    expect(half && "error" in half && half.error.unfinished).toBe(true);
    expect(curveOf([], "deg")).toBeNull();
  });
  it("shows what matters: crossings, the turning point and where two curves meet", () => {
    const line = curve("x", "+", "2");
    const f = fit([parabola, line], false, "deg");
    expect([f.x0 < -2, f.x1 > 4, f.y0 < -6.25, f.y1 > 6]).toEqual([true, true, true, true]);
    const words = Object.fromEntries(pointWords(pointsOf([parabola, line], f.x0, f.x1)).map((w) => [w.name, w.at]));
    expect(words["They meet at"]).toBe("(−2, 0), (4, 6)");
    expect(words["Crosses the x-axis at"]).toBe("−2, 3");
    expect(words["Lowest point"]).toBe("(0.5, −6.25)");
  });
  it("opens a sine over a full turn each way", () => {
    expect(fit([curve("sin", "x")], true, "deg")).toMatchObject({ x0: -360, x1: 360 });
    expect(axisStep(720, 6, true)).toBe(180);
    expect(axisStep(20, 6)).toBe(5);
  });
});

it("never opens an exam paper in a mode the exam does not allow", () => {
  expect(openIn("graph", true)).toBe("scientific");
  expect(openIn("standard", true)).toBe("standard");
  expect(openIn("length", false)).toBe("length");
  expect(modeOf("currency").name).toBe("Currency");
});
