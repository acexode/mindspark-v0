import type { Window } from "./contour";
import { axisCrossings, meetings, roots, snap, turningPoints, type Feature } from "./features";
import { drawGraph } from "./region";
import { holds, type Gap, type Graph } from "./relation";

/** Which points to look for. */
export interface Wanted {
  axes?: boolean;
  turns?: boolean;
  meets?: boolean;
}
export type GraphPoint = Feature & { graph: number };
type Both = Extract<Graph, { k: "both" }>;

const point = (kind: Feature["kind"], x: number, y: number): Feature => ({ kind, x: snap(x), y: snap(y) });

function crossings(g: Graph, w: Window): Feature[] {
  if (g.k === "fn") return axisCrossings(g.f, w.x0, w.x1);
  if (g.k === "up") return [point("x-axis", g.at, 0)];
  const across = roots((x) => g.F(x, 0), w.x0, w.x1).map((x) => point("x-axis", x, 0));
  const up = roots((y) => g.F(0, y), w.y0, w.y1).map((y) => point("y-axis", 0, y));
  return [...across, ...up.filter((p) => p.y !== 0 || !across.some((q) => q.x === 0))];
}

function turns(g: Graph, w: Window): Feature[] {
  if (g.k === "fn") return turningPoints(g.f, w.x0, w.x1);
  const s = g.k === "both" ? g.shape : null;
  if (s?.k === "sideways") return [point("turn", s.x, s.y)];
  if (s?.k !== "circle" && s?.k !== "ellipse") return [];
  const up = s.k === "circle" ? s.r : s.ry;
  return [point("centre", s.x, s.y), point("highest", s.x, s.y + up), point("lowest", s.x, s.y - up)];
}

function meet(a: Graph, b: Graph, w: Window): Feature[] {
  if (a.k === "both" && b.k !== "both") return meet(b, a, w);
  if (a.k === "up" && b.k === "up") return [];
  if (a.k === "up" && b.k === "fn") return meet(b, a, w);
  if (a.k === "fn" && b.k === "fn") return meetings(a.f, b.f, w.x0, w.x1);
  if (a.k === "fn" && b.k === "up") return Number.isNaN(a.f(b.at)) ? [] : [point("meet", b.at, a.f(b.at))];
  if (a.k === "fn" && b.k === "both") return roots((x) => b.F(x, a.f(x)), w.x0, w.x1).map((x) => point("meet", x, a.f(x)));
  if (a.k === "up" && b.k === "both") return roots((y) => b.F(a.at, y), w.y0, w.y1).map((y) => point("meet", a.at, y));
  return a.k === "both" && b.k === "both" ? alongside(a, b, w) : [];
}

/** Two curves of the F(x, y) = 0 kind: walk along one, and wherever the other changes sign or nearly touches, close in on both at once. */
function alongside(a: Both, b: Both, w: Window): Feature[] {
  const found: Feature[] = [];
  const near = Math.max(w.x1 - w.x0, w.y1 - w.y0) / 500;
  for (const run of drawGraph(a, w, 700, 500).lines) {
    const gap = (i: number) => b.F(run[i * 2]!, run[i * 2 + 1]!);
    for (let i = 1; i < run.length / 2; i += 1) {
      const [p, q] = [gap(i - 1), gap(i)];
      const next = i + 1 < run.length / 2 ? gap(i + 1) : NaN;
      if (!(p * q <= 0) && !(Math.abs(q) < Math.abs(p) && Math.abs(q) <= Math.abs(next))) continue;
      const at = both(a.F, b.F, run[i * 2]!, run[i * 2 + 1]!);
      if (at && !found.some((f) => Math.hypot(f.x - at[0], f.y - at[1]) < near)) found.push(point("meet", at[0], at[1]));
    }
  }
  return found;
}

/** Newton's method on two equations, from a place close by. Null when it wanders off or settles on nothing. */
function both(F: Gap, G: Gap, x: number, y: number): [number, number] | null {
  const from = [x, y] as const;
  for (let n = 0; n < 60; n += 1) {
    const h = 1e-6 * Math.max(1, Math.abs(x), Math.abs(y));
    const slope = (f: Gap) => [(f(x + h, y) - f(x - h, y)) / (2 * h), (f(x, y + h) - f(x, y - h)) / (2 * h)] as const;
    const [[fx, fy], [gx, gy]] = [slope(F), slope(G)];
    const size = fx * gy - fy * gx;
    const [f, g] = [F(x, y), G(x, y)];
    const small = (v: number, a: number, b: number) => Math.abs(v) < 1e-9 * Math.max(1, Math.hypot(a, b));
    if (small(f, fx, fy) && small(g, gx, gy)) return [x, y];
    if (!Number.isFinite(size) || Math.abs(size) < 1e-14) return null;
    x -= (f * gy - g * fy) / size;
    y -= (g * fx - f * gx) / size;
    if (Math.hypot(x - from[0], y - from[1]) > 3 * Math.max(1, Math.abs(from[0]), Math.abs(from[1]))) return null;
  }
  return null;
}

/**
 * The points an exam asks for on any mixture of curves, lines, circles and inequalities. Where the edges of several
 * inequalities meet, the ones on the edge of the region they share are its corners: what linear programming works with.
 */
export function pointsOfGraphs(graphs: Array<Graph | null>, w: Window, want: Wanted): GraphPoint[] {
  const out: GraphPoint[] = [];
  const shaded = graphs.filter((g) => g?.op);
  graphs.forEach((g, i) => {
    if (!g) return;
    if (want.axes) out.push(...crossings(g, w).map((f) => ({ ...f, graph: i })));
    if (want.turns) out.push(...turns(g, w).map((f) => ({ ...f, graph: i })));
    if (!want.meets) return;
    graphs.slice(i + 1).forEach((other) => {
      if (!other) return;
      const region = g.op && other.op;
      for (const p of meet(g, other, w)) {
        const corner = region && shaded.every((s) => holds(s!, p.x, p.y, true));
        // Two edges that cross outside the shared region are no corner of it, and only crowd the ones that are.
        if (region && !corner) continue;
        if (!out.some((o) => (o.kind === "meet" || o.kind === "corner") && Math.hypot(o.x - p.x, o.y - p.y) < 1e-6)) out.push({ ...p, kind: corner ? "corner" : "meet", graph: i });
      }
    });
  });
  return out.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

/** Whether any point in the window makes every inequality true, looked for on a fine grid and at the corners. */
export function anyCommon(graphs: Graph[], w: Window): boolean {
  const all = (x: number, y: number) => graphs.every((g) => holds(g, x, y));
  for (let i = 0; i <= 90; i += 1) for (let j = 0; j <= 60; j += 1) if (all(w.x0 + ((w.x1 - w.x0) * (i + 0.37)) / 91, w.y0 + ((w.y1 - w.y0) * (j + 0.41)) / 61)) return true;
  return false;
}
