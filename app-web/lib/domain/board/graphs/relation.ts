import type { Fn } from "./curve";
import { shapeOf, type Shape } from "./shape";

/**
 * What a graph is once it has been read, whoever read it (the Board on the server, the calculator in the browser):
 * a curve y = f(x), an upright line, or an equation in x and y together. With `op` it is an inequality, and `op`
 * always says how y (or x, or the gap between the two sides) compares with the edge.
 */
export type Op = "<" | "<=" | ">" | ">=";
export type Gap = (x: number, y: number) => number;
export type Graph =
  /** y = f(x), or y < f(x). */
  | { k: "fn"; f: Fn; straight: boolean; op?: Op }
  /** x = at, or x < at. */
  | { k: "up"; at: number; op?: Op }
  /** F(x, y) = 0, or F(x, y) < 0. */
  | { k: "both"; F: Gap; shape: Shape | null; op?: Op };

export const flip = (op: Op): Op => ({ "<": ">", "<=": ">=", ">": "<", ">=": "<=" }) [op] as Op;
export const isStrict = (op: Op) => op.length === 1;
export const isLess = (op: Op) => op[0] === "<";

const compare = (gap: number, op: Op, slack: number) => (isLess(op) ? gap < slack : gap > -slack) || (slack === 0 && !isStrict(op) && gap === 0);

/** Whether a point makes an inequality true. With `edge`, a point on the boundary counts whatever the sign. */
export function holds(g: Graph, x: number, y: number, edge = false): boolean {
  if (!g.op) return true;
  if (g.k === "fn") return compare(y - g.f(x), g.op, edge ? 1e-6 * Math.max(1, Math.abs(y)) : 0);
  if (g.k === "up") return compare(x - g.at, g.op, edge ? 1e-6 * Math.max(1, Math.abs(x)) : 0);
  if (!edge) return compare(g.F(x, y), g.op, 0);
  const h = 1e-4 * Math.max(1, Math.abs(x), Math.abs(y));
  const steep = Math.abs(g.F(x + h, y) - g.F(x - h, y)) + Math.abs(g.F(x, y + h) - g.F(x, y - h));
  return compare(g.F(x, y), g.op, 1e-9 + (steep / h) * 1e-6);
}

const PLACES = [-3.3, -1.7, -0.6, 0.4, 1.3, 2.9, 5.2];
const near = (a: number, b: number, size: number) => Math.abs(a - b) < 1e-7 * Math.max(1, size);

export function isStraight(f: Fn): boolean {
  const [a, b] = [f(0), f(1) - f(0)];
  return [-7.3, ...PLACES, 11].every((x) => near(f(x), a + b * x, Math.abs(a) + Math.abs(b * x)));
}

/** How fast the gap grows with y at one x, when it grows evenly; null when it does not (y², or no value there). */
function slopeInY(F: Gap, x: number): number | null {
  const [a, b, c] = [F(x, 0), F(x, 1), F(x, 3)];
  return near(c - a, 3 * (b - a), Math.abs(a) + Math.abs(c)) ? b - a : null;
}

export const EMPTY = "No point (x, y) makes this true, so there is nothing to draw.";
export const EVERYWHERE = "Every point (x, y) makes this true, so there is no edge to draw.";

/** Sorts an equation or inequality in x and y, given as the gap between its sides, into the simplest graph it is. */
export function relate(F: Gap, op?: Op): Graph | { problem: string } {
  const slopes = PLACES.map((x) => (Number.isNaN(F(x, 0)) && Number.isNaN(F(x, 1)) ? undefined : slopeInY(F, x))).filter((s) => s !== undefined);
  const even = slopes.length > 0 && slopes.every((s) => s !== null);
  if (even && slopes.every((s) => Math.abs(s!) < 1e-12)) {
    // No y in it. One upright line when it is straight in x.
    const slope = F(1, 0) - F(0, 0);
    const at = -F(0, 0) / slope;
    if (Number.isFinite(at) && isStraight((x) => F(x, 0))) return { k: "up", at: at === 0 ? 0 : at, op: op && (slope > 0 ? op : flip(op)) };
  } else if (even && slopes.every((s) => Math.abs(s!) > 1e-12) && (!op || slopes.every((s) => s! > 0 === slopes[0]! > 0))) {
    const f: Fn = (x) => {
      const y = -F(x, 0) / (F(x, 1) - F(x, 0));
      return Number.isFinite(y) ? y : NaN;
    };
    // xy > 1 is above its curve on one side of the y-axis and below it on the other, so it is not "y > something".
    if (!op || !changesSide(F)) return { k: "fn", f, straight: isStraight(f), op: op && (slopes[0]! > 0 ? op : flip(op)) };
  }
  const found = shapeOf(F);
  if (found?.shape?.k === "none" || found?.shape?.k === "dot") {
    const most = F(97.3, 61.9);
    return { problem: op && isLess(op) === most < 0 ? EVERYWHERE : found.shape.k === "dot" ? `Only the point (${found.shape.x}, ${found.shape.y}) makes this true.` : EMPTY };
  }
  return { k: "both", F: found?.poly ?? F, shape: found?.shape ?? null, op };
}

function changesSide(F: Gap): boolean {
  const signs = [-83.1, -21.7, -8.9, ...PLACES, 9.4, 27.3, 71.9].map((x) => Math.sign(F(x, 1) - F(x, 0))).filter((s) => s);
  return signs.some((s) => s !== signs[0]);
}
