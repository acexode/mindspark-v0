import type { Window } from "@/lib/domain/board/graphs/contour";
import type { Feature } from "@/lib/domain/board/graphs/features";
import { anyCommon, pointsOfGraphs } from "@/lib/domain/board/graphs/points";
import type { Graph } from "@/lib/domain/board/graphs/relation";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import { regionWords, shapeWords } from "@/lib/domain/board/graphs/words";
import type { AngleMode, Token } from "./types";

/** The window onto a graph, and what is worth saying about what is in it. Reading a line is rule.ts. */
export type Frame = Window;

const TRIG = new Set(["sin", "cos", "tan"]);
export const hasTrig = (tokens: Token[]) => tokens.some((t) => typeof t === "string" && TRIG.has(t));

export const SQUARE: Frame = { x0: -10, x1: 10, y0: -7, y1: 7 };

const isRound = (g: Graph) => g.k === "both";
/** A circle has to look like one, so a graph of x and y together has the same scale both ways. The window only ever grows. */
export function square(f: Frame, graphs: Graph[], w: number, h: number): Frame {
  if (!graphs.some(isRound)) return f;
  const unit = Math.max((f.x1 - f.x0) / w, (f.y1 - f.y0) / h);
  const [cx, cy, a, b] = [(f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2, (unit * w) / 2, (unit * h) / 2];
  return { x0: cx - a, x1: cx + a, y0: cy - b, y1: cy + b };
}

/** The box round a circle or an ellipse. */
function boxOf(g: Graph): Frame | null {
  const s = g.k === "both" ? g.shape : null;
  if (s?.k !== "circle" && s?.k !== "ellipse") return null;
  const [rx, ry] = s.k === "circle" ? [s.r, s.r] : [s.rx, s.ry];
  return { x0: s.x - rx, x1: s.x + rx, y0: s.y - ry, y1: s.y + ry };
}
/** Whether a circle or an ellipse runs out of the window. */
export const cutOff = (graphs: Graph[], f: Frame) =>
  graphs.some((g) => {
    const b = boxOf(g);
    return b !== null && (b.x0 <= f.x0 || b.x1 >= f.x1 || b.y0 <= f.y0 || b.y1 >= f.y1);
  });

/** A window that shows what matters: where the graphs cross the axes, turn and meet, with every circle whole. */
export function fit(graphs: Graph[], trig: boolean, mode: AngleMode): Frame {
  if (!graphs.length) return SQUARE;
  const wide = trig ? (mode === "deg" ? 360 : 2 * Math.PI) : 10;
  let [x0, x1] = [-wide, wide];
  const sides = graphs.flatMap((g): Array<[number, number]> => {
    const b = boxOf(g);
    if (b) return [[b.x0, b.y0], [b.x1, b.y1]];
    const s = g.k === "both" ? g.shape : null;
    // Room to see which way it opens.
    return s?.k === "sideways" ? [[s.x + (s.opens === "right" ? 6 : -6), s.y + 4], [s.x, s.y - 4]] : [];
  });
  const points = pointsOf(graphs, { x0, x1, y0: -wide, y1: wide });
  if (!trig && (points.length || sides.length)) {
    const xs = [...points.map((p) => p.x), ...sides.map(([x]) => x), 0];
    const [low, high] = [Math.min(...xs), Math.max(...xs)];
    const half = Math.max(((high - low) / 2) * (sides.length ? 1.25 : 1.5), 3);
    const middle = (low + high) / 2;
    [x0, x1] = [middle - half, middle + half];
  }
  // Heights along the curves, less the steepest parts, so a parabola's arms do not flatten its turn.
  const ys = graphs.flatMap((g) => (g.k === "fn" ? Array.from({ length: 81 }, (_, i) => g.f(x0 + ((x1 - x0) * i) / 80)) : [])).filter((y) => Number.isFinite(y)).sort((a, b) => a - b);
  const part = (p: number) => ys[Math.round((ys.length - 1) * p)] ?? 0;
  const seen = [0, part(0.2), part(0.8), ...sides.map(([, y]) => y), ...points.filter((p) => p.x >= x0 && p.x <= x1).map((p) => p.y)];
  const [low, high] = [Math.min(...seen), Math.max(...seen)];
  const half = Math.max(((high - low) / 2) * 1.3, trig ? 1.3 : ys.length ? 1 : 3);
  return { x0, x1, y0: (low + high) / 2 - half, y1: (low + high) / 2 + half };
}

/** Everything worth marking in the window, each once. */
export const pointsOf = (graphs: Graph[], frame: Frame): Feature[] => pointsOfGraphs(graphs, frame, { axes: true, turns: true, meets: true });

/** What the graphs are, before their points: a circle's centre and radius, or which part an inequality shades. */
export function graphNotes(graphs: Graph[], frame: Frame, unwanted: boolean): string[] {
  const shapes = graphs.flatMap((g) => shapeWords(g) ?? []);
  const shaded = graphs.filter((g) => g.op);
  if (shaded.length < 2) return [...shapes, ...shaded.flatMap((g) => regionWords(g) ?? []), ...(shaded.length && unwanted ? ["The part left clear is the answer."] : [])];
  const both = !anyCommon(shaded, frame) ? "No point in view makes both true." : unwanted ? "The part left clear makes both true." : "The shaded part makes both true.";
  return [both, ...shapes];
}

const MAX_NAMED = 6;
const place = (p: Feature) => `(${tidy(p.x)}, ${tidy(p.y)})`;
/** The points in words, one line for each kind, in the order an exam asks for them. */
export function pointWords(points: Feature[]): Array<{ name: string; at: string }> {
  const kinds: Array<[string, Feature["kind"], (p: Feature) => string]> = [
    ["Corner of the region", "corner", place],
    ["They meet at", "meet", place],
    ["Crosses the x-axis at", "x-axis", (p) => tidy(p.x)],
    ["Crosses the y-axis at", "y-axis", (p) => tidy(p.y)],
    ["Turns at", "turn", place],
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
