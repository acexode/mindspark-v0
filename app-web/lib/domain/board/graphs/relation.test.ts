import { describe, expect, it } from "vitest";
import { graphOf } from "./curve";
import { contour } from "./contour";
import { readCurve } from "./read";
import { anyCommon, pointsOfGraphs } from "./points";
import { drawGraph } from "./region";
import { flip, holds, relate, type Graph } from "./relation";
import { regionWords, shapeWords } from "./words";

const WIN = { x0: -10, x1: 10, y0: -7, y1: 7 };
const graph = (latex: string): Graph => {
  const r = readCurve(latex);
  if (!r.ok) throw new Error(`${latex}: ${r.message}`);
  const g = graphOf(r.curve);
  if (!g) throw new Error(`${latex}: no graph`);
  return g;
};
/** Even-odd: is the point inside the outlines? */
const covered = (areas: number[][], x: number, y: number) =>
  areas.reduce((odd, a) => {
    let inside = odd;
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if (a[i + 1]! > y !== a[j + 1]! > y && x < ((a[j]! - a[i]!) * (y - a[i + 1]!)) / (a[j + 1]! - a[i + 1]!) + a[i]!) inside = !inside;
    return inside;
  }, false);

describe("reading inequalities and curves in x and y", () => {
  it.each([
    ["y<2x+1", "fn", "<", [[0, 0, true], [0, 1, false], [0, 2, false]]],
    ["y\\le2x+1", "fn", "<=", [[0, 1, true], [0, 2, false]]],
    ["y\\ge x^2-4", "fn", ">=", [[0, 0, true], [0, -4, true], [0, -5, false]]],
    ["2x+1>y", "fn", "<", [[0, 0, true], [0, 2, false]]],
    ["2x+3y\\leq12", "fn", "<=", [[0, 0, true], [3, 2, true], [6, 3, false]]],
    ["2x-3y<=6", "fn", ">=", [[0, 0, true], [6, 0, false]]],
    ["x>3", "up", ">", [[4, 0, true], [3, 0, false]]],
    ["-2x\\ge6", "up", "<=", [[-3, 0, true], [-4, 1, true], [0, 0, false]]],
    ["x\\geqslant0", "up", ">=", [[0, 0, true], [-1, 0, false]]],
    ["x^{2}+y^{2}<25", "both", "<", [[3, 3, true], [3, 4, false], [5, 5, false]]],
    ["x^2+y^2≥25", "both", ">=", [[3, 4, true], [0, 0, false]]],
    ["xy>1", "both", ">", [[2, 2, true], [-2, -2, true], [2, -2, false]]],
    ["f(x)<x", "fn", "<", [[1, 0, true]]],
  ] as const)("%s", (latex, k, op, points) => {
    const g = graph(latex);
    expect([g.k, g.op]).toEqual([k, op]);
    const { areas } = drawGraph(g, WIN, 700, 490);
    for (const [x, y, yes] of points) {
      expect(holds(g, x, y), `(${x}, ${y})`).toBe(yes);
      // The picture agrees, away from the edge itself.
      const onEdge = holds(g, x, y, true) && holds({ ...g, op: flip(g.op!) }, x, y, true);
      if (!onEdge) expect(covered(areas, x, y), `picture (${x}, ${y})`).toBe(yes);
    }
  });

  it.each([
    ["x^2+y^2=25", { k: "circle", x: 0, y: 0, r: 5 }, "Circle, centre (0, 0), radius 5"],
    ["(x-2)^2+(y+1)^2=9", { k: "circle", x: 2, y: -1, r: 3 }, "Circle, centre (2, −1), radius 3"],
    ["x^2+y^2-4x+6y-12=0", { k: "circle", x: 2, y: -3, r: 5 }, "Circle, centre (2, −3), radius 5"],
    ["\\frac{x^2}{9}+\\frac{y^2}{4}=1", { k: "ellipse", x: 0, y: 0, rx: 3, ry: 2 }, "Ellipse, centre (0, 0), 6 wide and 4 high"],
    ["x=y^2-4", { k: "sideways", x: -4, y: 0, opens: "right" }, "Parabola on its side, turning at (−4, 0) and opening to the right"],
    ["y^2=-8x", { k: "sideways", x: 0, y: 0, opens: "left" }, "Parabola on its side, turning at (0, 0) and opening to the left"],
  ] as const)("names %s", (latex, shape, words) => {
    const g = graph(latex);
    expect(g.k === "both" && g.shape).toEqual(shape);
    expect(shapeWords(g)).toBe(words);
  });

  it.each(["x^2+y^2=-4", "x^2+y^2=0", "x^2+y^2>-1", "1<x<4", "y\\ne x", "x^2+ky^2=1", "y<", "<3", "y=y+1", "x^2=-4", "3<5"])("gives a reason for %s", (latex) => {
    const r = readCurve(latex);
    expect(r.ok, latex).toBe(false);
    if (!r.ok) expect(r.message.length).toBeGreaterThan(20);
  });

  it("says which side and whether the edge counts", () => {
    expect(regionWords(graph("y<2x+1"))).toBe("Below the line. Dashed: points on the edge are not included.");
    expect(regionWords(graph("y\\ge x^2"))).toBe("Above the curve. Solid: points on the edge are included.");
    expect(regionWords(graph("x>3"))).toMatch(/^To the right of the line/);
    expect(regionWords(graph("x^2+y^2\\le25"))).toMatch(/^Inside the circle/);
    expect(regionWords(graph("x^2+y^2>25"))).toMatch(/^Outside the circle/);
    expect(regionWords(graph("x>y^2"))).toMatch(/^Inside the curve/);
    expect(regionWords(graph("y=x"))).toBeNull();
  });
});

describe("following a curve", () => {
  const circle = (x: number, y: number) => x * x + y * y - 25;
  it("is one closed run, with every point on the circle", () => {
    const { lines, areas } = contour(circle, WIN, 100, 70);
    expect([lines.length, areas.length]).toEqual([1, 1]);
    const run = lines[0]!;
    expect([run[0], run[1]]).toEqual(run.slice(-2));
    for (let i = 0; i < run.length; i += 2) expect(Math.hypot(run[i]!, run[i + 1]!)).toBeCloseTo(5, 6);
  });
  it("finds a circle smaller than a block, and both halves of a hyperbola", () => {
    expect(contour((x, y) => (x - 3.1) ** 2 + (y - 2.2) ** 2 - 0.09, WIN, 100, 70).lines).toHaveLength(1);
    expect(contour((x, y) => x * y - 1, WIN, 100, 70).lines).toHaveLength(2);
  });
  it("does not draw a line where 1/x leaps", () => {
    for (const run of contour((x, y) => 1 / x - y * y, WIN, 100, 70).lines) for (let i = 0; i < run.length; i += 2) expect(run[i]).toBeGreaterThan(0.015);
  });
  it("asks for few values of the function", () => {
    let asked = 0;
    contour((x, y) => ((asked += 1), circle(x, y)), WIN, 200, 140);
    expect(asked).toBeLessThan(12_000);
  });
});

describe("points on graphs of every kind", () => {
  const at = (kind: string, ps: ReturnType<typeof pointsOfGraphs>) => ps.filter((p) => p.kind === kind).map((p) => [p.x, p.y]).sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
  it("a circle's crossings, centre, top and bottom", () => {
    const ps = pointsOfGraphs([graph("(x-2)^2+(y+1)^2=9")], WIN, { axes: true, turns: true });
    const [a, b] = [Math.sqrt(8), Math.sqrt(5)];
    expect(at("x-axis", ps).map((p) => p[0])).toEqual([expect.closeTo(2 - a, 8), expect.closeTo(2 + a, 8)]);
    expect(at("y-axis", ps).map((p) => p[1])).toEqual([expect.closeTo(-1 - b, 8), expect.closeTo(-1 + b, 8)]);
    expect([at("centre", ps), at("highest", ps), at("lowest", ps)]).toEqual([[[2, -1]], [[2, 2]], [[2, -4]]]);
  });
  it.each([
    ["x^2+y^2=25", "y=x+1", [[-4, -3], [3, 4]]],
    ["x^2+y^2=25", "x=3", [[3, -4], [3, 4]]],
    ["x^2+y^2=25", "y=5", [[0, 5]]],
    ["x^2+y^2=25", "(x-8)^2+y^2=41", [[3, -4], [3, 4]]],
    ["x^2+y^2=4", "(x-3)^2+y^2=1", [[2, 0]]],
    ["x=3", "2x+y=7", [[3, 1]]],
    ["x=3", "x=4", []],
  ])("%s meets %s", (a, b, want) => {
    const got = at("meet", pointsOfGraphs([graph(a), graph(b)], WIN, { meets: true }));
    expect(got).toHaveLength(want.length);
    want.forEach((p, i) => p.forEach((n, j) => expect(got[i]![j]).toBeCloseTo(n, 4)));
  });
  it("the corners of the region several inequalities share", () => {
    const all = ["x\\ge0", "y\\ge0", "x+y\\le6", "2x+y\\le8"].map(graph);
    const ps = pointsOfGraphs(all, WIN, { meets: true });
    expect(at("corner", ps)).toEqual([[0, 0], [0, 6], [2, 4], [4, 0]]);
    // (0, 8) and (6, 0) are where edges cross outside the region: not corners, so not marked.
    expect(at("meet", ps)).toEqual([]);
    expect(anyCommon(all, WIN)).toBe(true);
    expect(anyCommon(["y>x+1", "y<x-1"].map(graph), WIN)).toBe(false);
  });
});

it("sorts what it is given whoever read it", () => {
  expect(relate((x, y) => 3 * y - 6 * x, ">")).toMatchObject({ k: "fn", straight: true, op: ">" });
  expect(relate((_x, y) => y * y - 4)).toMatchObject({ k: "both", shape: null });
});
