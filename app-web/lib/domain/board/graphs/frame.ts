import type { Axes, BoardDoc } from "../types";
import { union, type Box } from "../view";
import { graphOf, type ReadCurve } from "./curve";
import { pointsOfGraphs } from "./points";
import type { Graph } from "./relation";
import { scaleFor } from "./ticks";

/** Round the origin: where a graph is first looked at. */
const HOME_BOX: Box = { minX: -6, maxX: 6, minY: -4.5, maxY: 4.5 };
/** Squares from the origin past which a point is left out of the picture instead of shrinking everything to reach it. */
const FAR = 26;

/** What the graphs cover, in squares: the space round the origin, whole circles, and the corners of a shaded region. */
export function graphBox(doc: BoardDoc, graphs: Graph[]): Box | null {
  if (!doc.curves.length) return null;
  const { x: sx, y: sy } = doc.axes;
  const window = { x0: -FAR * sx, x1: FAR * sx, y0: -FAR * sy, y1: FAR * sy };
  const round = graphs.flatMap((g): Box[] => {
    const s = g.k === "both" ? g.shape : null;
    if (s?.k !== "circle" && s?.k !== "ellipse") return [];
    const [rx, ry] = s.k === "circle" ? [s.r, s.r] : [s.rx, s.ry];
    return [{ minX: (s.x - rx) / sx - 1, maxX: (s.x + rx) / sx + 1, minY: (s.y - ry) / sy - 1, maxY: (s.y + ry) / sy + 1 }];
  });
  const corners = graphs.filter((g) => g.op).length > 1 ? pointsOfGraphs(graphs, window, { meets: true }).filter((p) => p.kind === "corner") : [];
  const boxes = [...round, ...corners.map((p): Box => ({ minX: p.x / sx - 1.5, maxX: p.x / sx + 1.5, minY: p.y / sy - 1.5, maxY: p.y / sy + 1.5 }))];
  return union([HOME_BOX, ...boxes.filter((b) => b.minX > -FAR && b.maxX < FAR && b.minY > -FAR && b.maxY < FAR)]);
}

export const graphsOf = (doc: BoardDoc, curves: Readonly<Record<string, ReadCurve>>): Graph[] =>
  doc.curves.flatMap((c) => {
    const read = curves[c.latex];
    const g = read && !c.hidden ? graphOf(read, Boolean(doc.degrees)) : null;
    return g ? [g] : [];
  });

/** A scale for each axis that brings the first graph onto the paper: 40x + 30y ≤ 2400 meets the axes at 60 and 80. */
export function openingAxes(g: Graph): Axes | null {
  const reach = { x: 0, y: 0 };
  if (g.k === "up") reach.x = Math.abs(g.at);
  else if (g.k === "fn" && g.straight) {
    reach.y = Math.abs(g.f(0));
    reach.x = Math.abs(g.f(0) / (g.f(1) - g.f(0))) || 0;
    if (!Number.isFinite(reach.x)) reach.x = 0;
  } else if (g.k === "both" && g.shape && "r" in g.shape) reach.x = reach.y = Math.max(Math.abs(g.shape.x), Math.abs(g.shape.y)) + g.shape.r;
  else if (g.k === "both" && g.shape && "rx" in g.shape) [reach.x, reach.y] = [Math.abs(g.shape.x) + g.shape.rx, Math.abs(g.shape.y) + g.shape.ry];
  if (Math.max(reach.x, reach.y) <= 12) return null;
  const round = g.k === "both";
  const x = scaleFor(Math.max(reach.x, 1), 10);
  const y = scaleFor(Math.max(reach.y, 1), 7);
  // A circle must look like one.
  return round ? { x: Math.max(x, y), y: Math.max(x, y) } : { x, y };
}
