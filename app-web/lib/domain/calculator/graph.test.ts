import { describe, expect, it } from "vitest";
import { holds, type Graph } from "@/lib/domain/board/graphs/relation";
import { axisStep, cutOff, fit, graphNotes, pointsOf, pointWords, square, SQUARE } from "./graph";
import { GRAPH_KEYBOARD, inWords, KEYBOARD } from "./keys";
import { press, START } from "./machine";
import { graphOfRule, isWhole, readRule } from "./rule";
import type { Token } from "./types";

/** Types a line on the keyboard, one character at a time. ^2 is the squared key. */
const typed = (text: string): Token[] => {
  let line = START;
  for (const c of text.replaceAll("^2", "²")) {
    const tokens = c === "²" ? ["²"] : (GRAPH_KEYBOARD[c] ?? KEYBOARD[c]);
    if (!tokens) throw new Error(`no key for ${c}`);
    line = press(line, { do: "type", tokens });
  }
  return line.tokens;
};
const of = (tokens: Token[]): Graph => {
  const g = graphOfRule(tokens, "deg");
  if (!g || !("graph" in g)) throw new Error(g ? g.error.message : "empty");
  return g.graph;
};
const graph = (text: string) => of(typed(text));
const height = (g: Graph, x: number) => (g.k === "fn" ? g.f(x) : NaN);
const words = (graphs: Graph[], frame = SQUARE) => Object.fromEntries(pointWords(pointsOf(graphs, frame)).map((w) => [w.name, w.at]));

describe("a circle in the window", () => {
  const circle = graph("x^2+y^2=25");
  it("is seen to be cut off, and is whole after fitting, whatever shape the paper is", () => {
    expect(cutOff([circle], { x0: -10, x1: 10, y0: -4, y1: 4 })).toBe(true);
    expect(cutOff([graph("y<2x+1")], { x0: -1, x1: 1, y0: -1, y1: 1 })).toBe(false);
    for (const [w, h] of [[336, 200], [1400, 420], [350, 260]] as const) expect(cutOff([circle], square(fit([circle], false, "deg"), [circle], w, h))).toBe(false);
  });
  it("crosses both axes in the window that is drawn", () => {
    const seen = words([circle], square(fit([circle], false, "deg"), [circle], 1400, 420));
    expect(seen["Crosses the x-axis at"]).toBe("\u22125, 5");
    expect(seen["Highest point"]).toBe("(0, 5)");
  });
});

describe("curves", () => {
  it("reads a rule as it is written", () => {
    expect(height(graph("2x+1"), 3)).toBe(7);
    expect(height(graph("y=2x+1"), 3)).toBe(7);
    expect(height(graph("2x^2"), 3)).toBe(18);
    expect(height(graph("1/x"), 0)).toBeNaN();
    expect(height(of(["√", "x"]), -1)).toBeNaN();
    expect(height(of(["sin", "x"]), 30)).toBeCloseTo(0.5);
    expect(height(graph("2x+3y=12"), 0)).toBeCloseTo(4);
  });
  it("tells a line still being typed from one that is wrong", () => {
    for (const half of ["x+", "x^2+y^2", "y<", "x^2+y^2=", "y<2+"]) {
      const g = graphOfRule(typed(half), "deg");
      expect(g && "error" in g && g.error.unfinished, half).toBe(true);
    }
    expect(graphOfRule([], "deg")).toBeNull();
    const wrong = graphOfRule(typed("x^2+y^2=-4"), "deg");
    expect(wrong && "error" in wrong && [wrong.error.unfinished, wrong.error.message]).toEqual([false, "No point (x, y) makes this true, so there is nothing to draw."]);
  });
  it("shows what matters: crossings, the turning point and where two curves meet", () => {
    const both = [graph("x^2-x-6"), graph("x+2")];
    const f = fit(both, false, "deg");
    expect([f.x0 < -2, f.x1 > 4, f.y0 < -6.25, f.y1 > 6]).toEqual([true, true, true, true]);
    expect(words(both, f)).toMatchObject({ "They meet at": "(−2, 0), (4, 6)", "Crosses the x-axis at": "−2, 3", "Lowest point": "(0.5, −6.25)" });
  });
  it("opens a sine over a full turn each way", () => {
    expect(fit([of(["sin", "x"])], true, "deg")).toMatchObject({ x0: -360, x1: 360 });
    expect(axisStep(720, 6, true)).toBe(180);
    expect(axisStep(20, 6)).toBe(5);
  });
});

describe("inequalities, circles and upright lines", () => {
  it("types ≤ as < and then =, and puts y in front of a sign typed first", () => {
    expect(typed("y<=2x")).toEqual(["y", "≤", "2", "x"]);
    expect(typed(">3")).toEqual(["y", ">", "3"]);
    expect(typed("y<>3")).toEqual(["y", ">", "3"]);
    expect(typed("y<-3")).toEqual(["y", "<", "−", "3"]);
    expect(typed("y2")).toEqual(["y", "×", "2"]);
    expect([isWhole(typed("x>3")), isWhole(typed("x+3"))]).toEqual([true, false]);
    expect(inWords(typed("y<=2x+1"))).toBe("y is less than or equal to 2 x plus 1");
  });
  it.each([
    ["y<2x+1", [0, 0], [0, 1]],
    ["y>=x^2-4", [0, -4], [0, -5]],
    ["x>3", [4, 9], [3, 9]],
    ["2x+3y<=12", [3, 2], [4, 2]],
    ["2x-3y<6", [0, 0], [3, 0]],
    ["x^2+y^2<25", [3, 3], [3, 4]],
    ["2x+1>y", [0, 0], [0, 1]],
  ] as const)("%s", (text, yes, no) => {
    const g = graph(text);
    expect([holds(g, yes[0], yes[1]), holds(g, no[0], no[1])]).toEqual([true, false]);
  });
  it("says what a circle is, and keeps it round and whole", () => {
    const g = graph("(x-2)^2+(y+1)^2=9");
    expect(graphNotes([g], SQUARE, false)).toEqual(["Circle, centre (2, −1), radius 3"]);
    const f = square(fit([g], false, "deg"), [g], 336, 200);
    expect((f.x1 - f.x0) / 336).toBeCloseTo((f.y1 - f.y0) / 200, 9);
    expect([f.x0 < -1, f.x1 > 5, f.y0 < -4, f.y1 > 2]).toEqual([true, true, true, true]);
    expect(square(SQUARE, [graph("x+1")], 336, 200)).toBe(SQUARE);
    expect(words([graph("x^2+y^2=25"), graph("y=x+1")])["They meet at"]).toBe("(−4, −3), (3, 4)");
  });
  it("says in words what is shaded", () => {
    const [a, b] = [graph("y<2x+1"), graph("x+y<=6")];
    expect(graphNotes([a], SQUARE, false)).toEqual(["Below the line. Dashed: points on the edge are not included."]);
    expect(graphNotes([a, b], SQUARE, false)[0]).toBe("The shaded part makes both true.");
    expect(graphNotes([a, b], SQUARE, true)[0]).toBe("The part left clear makes both true.");
    expect(graphNotes([graph("y>x+1"), graph("y<x-1")], SQUARE, false)[0]).toBe("No point in view makes both true.");
    expect(words([a, b])["Corner of the region"]).toMatch(/^\(1\.67, 4\.33\)$/);
  });
  it("draws each side of the sign as it would be written", () => {
    // The 2 of y² is raised by its own key; a typed power is marked where it stands in the whole line.
    expect(readRule(["x", "^", "2", "=", "y", "^", "3"], "deg").raised).toEqual([{ from: 2, to: 3 }, { from: 6, to: 7 }]);
  });
});
