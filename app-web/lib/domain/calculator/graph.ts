import { axisCrossings, meetings, turningPoints, type Feature } from "@/lib/domain/board/graphs/features";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import { read, valueAt } from "./read";
import type { AngleMode, CalcError, Token } from "./types";

/** Curves y = … typed on the calculator's own keys, read by the same reader as a sum. */
export type Curve = (x: number) => number;
export interface Frame {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Places to try a rule at. One of them works for any rule that has values at all. */
const TRIES = [1.37, 0.41, -1.3, 7.7, -7.7, 40.3];

/** The curve, or why the line cannot be drawn. Null for an empty line. */
export function curveOf(tokens: Token[], mode: AngleMode): { curve: Curve } | { error: CalcError } | null {
  if (!tokens.length) return null;
  let error: CalcError | null = null;
  for (const n of TRIES) {
    const r = read(tokens, mode, { n, x: null });
    if (r.answer) return { curve: (x) => valueAt(tokens, mode, x) };
    error ??= r.error;
  }
  return error ? { error } : null;
}

const TRIG = new Set(["sin", "cos", "tan"]);
export const hasTrig = (tokens: Token[]) => tokens.some((t) => typeof t === "string" && TRIG.has(t));

export const SQUARE: Frame = { x0: -10, x1: 10, y0: -7, y1: 7 };

/** A window that shows what matters: where the curves cross the axes, turn and meet. */
export function fit(curves: Curve[], trig: boolean, mode: AngleMode): Frame {
  if (!curves.length) return SQUARE;
  const wide = trig ? (mode === "deg" ? 360 : 2 * Math.PI) : 10;
  let [x0, x1] = [-wide, wide];
  const points = pointsOf(curves, x0, x1);
  if (!trig && points.length) {
    const xs = [...points.map((p) => p.x), 0];
    const [low, high] = [Math.min(...xs), Math.max(...xs)];
    const half = Math.max(((high - low) / 2) * 1.5, 3);
    const middle = (low + high) / 2;
    [x0, x1] = [middle - half, middle + half];
  }
  // Heights along the curves, less the steepest parts, so a parabola's arms do not flatten its turn.
  const ys = curves.flatMap((f) => Array.from({ length: 81 }, (_, i) => f(x0 + ((x1 - x0) * i) / 80))).filter((y) => Number.isFinite(y)).sort((a, b) => a - b);
  const part = (p: number) => ys[Math.round((ys.length - 1) * p)] ?? 0;
  const seen = [0, part(0.2), part(0.8), ...points.filter((p) => p.x >= x0 && p.x <= x1).map((p) => p.y)];
  const [low, high] = [Math.min(...seen), Math.max(...seen)];
  const half = Math.max(((high - low) / 2) * 1.3, trig ? 1.3 : 1);
  return { x0, x1, y0: (low + high) / 2 - half, y1: (low + high) / 2 + half };
}

/** Everything worth marking in the window, each once. */
export function pointsOf(curves: Curve[], x0: number, x1: number): Feature[] {
  const own = curves.flatMap((f) => [...axisCrossings(f, x0, x1), ...turningPoints(f, x0, x1)]);
  const met = curves.length > 1 ? meetings(curves[0]!, curves[1]!, x0, x1) : [];
  return [...met, ...own].filter((p) => Number.isFinite(p.y));
}

const MAX_NAMED = 6;
const place = (p: Feature) => `(${tidy(p.x)}, ${tidy(p.y)})`;
/** The points in words, one line for each kind, in the order an exam asks for them. */
export function pointWords(points: Feature[]): Array<{ name: string; at: string }> {
  const kinds: Array<[string, Feature["kind"], (p: Feature) => string]> = [
    ["They meet at", "meet", place],
    ["Crosses the x-axis at", "x-axis", (p) => tidy(p.x)],
    ["Crosses the y-axis at", "y-axis", (p) => tidy(p.y)],
    ["Highest point", "highest", place],
    ["Lowest point", "lowest", place],
  ];
  return kinds.flatMap(([name, kind, say]) => {
    const found = [...new Set(points.filter((p) => p.kind === kind).map(say))];
    if (!found.length) return [];
    const more = found.length - MAX_NAMED;
    return [{ name, at: `${found.slice(0, MAX_NAMED).join(", ")}${more > 0 ? ` and ${more} more` : ""}` }];
  });
}

/** Zooms about a point. */
export function zoom(f: Frame, by: number, x = (f.x0 + f.x1) / 2, y = (f.y0 + f.y1) / 2): Frame {
  const width = (f.x1 - f.x0) * by;
  if (width < 1e-3 || width > 1e6) return f;
  return { x0: x - (x - f.x0) * by, x1: x + (f.x1 - x) * by, y0: y - (y - f.y0) * by, y1: y + (f.y1 - y) * by };
}
export const slide = (f: Frame, dx: number, dy: number): Frame => ({ x0: f.x0 + dx, x1: f.x1 + dx, y0: f.y0 + dy, y1: f.y1 + dy });

/** How far apart to number an axis: 1, 2 or 5 at some power of ten, or round angles in degrees. */
export function axisStep(span: number, most: number, angles = false): number {
  const least = span / most;
  if (angles && least > 10) return [15, 30, 45, 90, 180, 360].find((s) => s >= least) ?? Math.ceil(least / 360) * 360;
  const ten = 10 ** Math.floor(Math.log10(least));
  return ([1, 2, 5, 10].find((s) => s * ten >= least * 0.999) ?? 10) * ten;
}
