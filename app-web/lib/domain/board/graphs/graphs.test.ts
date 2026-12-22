import { describe, expect, it } from "vitest";
import { functionOf, sample } from "./curve";
import { axisCrossings, meetings, roots, turningPoints } from "./features";
import { readCurve } from "./read";
import { multiples, scaleFor, squareStep, tidy } from "./ticks";

const fn = (latex: string, degrees = false) => {
  const read = readCurve(latex);
  if (!read.ok) throw new Error(`${latex}: ${read.message}`);
  const f = functionOf(read.curve, degrees);
  if (!f) throw new Error("upright");
  return f;
};

describe("readCurve", () => {
  it.each([
    ["y=x^2-4", 3, 5],
    ["x^2-3x+2", 1, 0],
    ["f(x)=2x+1", 2, 5],
    ["y=2x^{2}+3x-5", 1, 0],
    ["2x+3y=6", 0, 2],
    ["y-x=1", 4, 5],
    ["y=\\frac{1}{x}", 2, 0.5],
    ["y=\\sqrt{x}", 9, 3],
    ["y=\\sin x", 0, 0],
    ["y=sin(x)", Math.PI / 2, 1],
    ["y=5", 7, 5],
    ["y=x²", 3, 9],
    ["y=2^x", 3, 8],
  ])("reads %s", (latex, x, y) => expect(fn(latex)(x)).toBeCloseTo(y, 9));

  it("reads an upright line", () => {
    expect(readCurve("x=3")).toEqual({ ok: true, curve: { form: "x", at: 3 } });
    expect(readCurve("2x=5")).toMatchObject({ curve: { at: 2.5 } });
  });

  it("takes angles in degrees when asked", () => {
    expect(fn("y=2\\sin(x)+1", true)(30)).toBeCloseTo(2, 9);
    expect(fn("y=x^2", true)(30)).toBe(900);
  });

  it.each(["", "y=", "hello world(", "y=ax+1", "x^2+y^2=25", "y>2x", "y=y+1", "x^2=4", "y=x=2", "y=alert(1)"])("gives a reason for %s", (latex) => {
    const read = readCurve(latex);
    expect(read.ok).toBe(false);
    if (!read.ok) expect(read.message.length).toBeGreaterThan(10);
  });
});

describe("sampling", () => {
  it("breaks at a gap and at a leap", () => {
    expect(sample(fn("y=\\frac{1}{x}"), -4, 4, 400, -5, 5).length).toBe(2);
    expect(sample(fn("y=\\tan x", true), 0, 360, 720, -5, 5).length).toBe(3);
    expect(sample(fn("y=x^3"), -4, 4, 400, -5, 5).length).toBe(1);
  });
});

describe("the points an exam asks for", () => {
  it.each([
    ["y=x^2-3x+2", [1, 2]],
    ["y=x^2", [0]],
    ["y=(x-2)^2", [2]],
    ["y=\\frac{1}{x}", []],
    ["y=x^2+1", []],
    ["y=x^3-x", [-1, 0, 1]],
    ["y=x^2-2", [-Math.SQRT2, Math.SQRT2]],
  ])("roots of %s", (latex, want) => {
    const got = roots(fn(latex), -6.1, 6.3);
    expect(got).toHaveLength(want.length);
    want.forEach((r, i) => expect(got[i]).toBeCloseTo(r, 6));
  });

  it("turning points, named", () => {
    expect(turningPoints(fn("y=x^2-3x+2"), -5, 6)).toEqual([{ kind: "lowest", x: 1.5, y: -0.25 }]);
    const cubic = turningPoints(fn("y=x^3-3x"), -4, 4);
    expect(cubic.map((p) => [p.kind, p.x, p.y])).toEqual([["highest", -1, 2], ["lowest", 1, -2]]);
    expect(turningPoints(fn("y=2x+1"), -4, 4)).toEqual([]);
    expect(turningPoints(fn("y=\\sin x", true), 0, 360).map((p) => p.x)).toEqual([90, 270]);
  });

  it("axis crossings and meetings", () => {
    expect(axisCrossings(fn("y=2x-4"), -5, 5)).toEqual([{ kind: "x-axis", x: 2, y: 0 }, { kind: "y-axis", x: 0, y: -4 }]);
    expect(meetings(fn("y=x^2"), fn("y=x+2"), -5, 5).map((p) => [p.x, p.y])).toEqual([[-1, 1], [2, 4]]);
    expect(meetings(fn("y=x"), fn("y=x"), -5, 5)).toEqual([]);
  });
});

describe("ticks", () => {
  it.each([[60, 1], [40, 2], [10, 5], [5, 10], [1, 50]])("at %d px a square, numbers every %d", (scale, step) => expect(squareStep(scale)).toBe(step));
  it("writes numbers as a student would", () => {
    expect(tidy(0.1 + 0.2)).toBe("0.3");
    expect(tidy(-2)).toBe("−2");
    expect(tidy(-0.0001)).toBe("0");
    expect(multiples(-2.5, 2.5, 1)).toEqual([-2, -1, 0, 1, 2]);
    expect(scaleFor(360, 14)).toBe(30);
  });
});
