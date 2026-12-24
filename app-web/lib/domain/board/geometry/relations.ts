import { asPoint } from "./evaluate";
import type { LineShape, ObjectId, Shape, Shapes } from "./types";

/**
 * The facts a construction can be asked to make true. Each is measured, not judged: the result is how far off it is
 * (cm for a distance, degrees for an angle), so the checker can tell exact from nearly from not at all.
 */
export const RELATIONS = {
  /** [line or circle, point]: goes through the point. */
  passes: { refs: 2, unit: "cm" },
  /** [line, A, B]: goes through the middle of AB. */
  halves: { refs: 3, unit: "cm" },
  /** [line, line] */
  perpendicular: { refs: 2, unit: "deg" },
  /** [line, line] */
  parallel: { refs: 2, unit: "deg" },
  /** [line, line] with `value` in degrees, 0 to 90. */
  angle: { refs: 2, unit: "deg" },
  /** [line, V, B] with `value` in degrees, 0 to 180: drawn out from V, it makes that angle with VB. Unlike `angle`, 60 is not 120. */
  arm: { refs: 3, unit: "deg" },
  /** [line, V, B, P, O, Q]: drawn out from V, it makes the same angle with VB as OQ makes with OP. */
  copies: { refs: 6, unit: "deg" },
  /** [line, line]: two different lines (0 when they are, far off when one lies on the other). */
  apart: { refs: 2, unit: "deg" },
  /** [line, P, V, Q]: runs along the inside bisector of angle PVQ. */
  bisects: { refs: 4, unit: "deg" },
  /** [A, B] with `value` in cm. */
  distance: { refs: 2, unit: "cm" },
  /** [point, A, B] with `value` as a share of AB: the point that far along from A (0.4 for 2 : 3). */
  divides: { refs: 3, unit: "cm" },
  /** [line, A, B]: the drawn line reaches both points. */
  joins: { refs: 3, unit: "cm" },
  /** [circle, line]: just touches it. */
  touches: { refs: 2, unit: "cm" },
  /** [circle, A, B, C]: its centre is inside the triangle (0 when it is, far off when not). */
  inside: { refs: 4, unit: "cm" },
} as const satisfies Record<string, { refs: number; unit: "cm" | "deg" }>;

/** The facts that need a `value`. */
export const VALUED: ReadonlySet<string> = new Set(["angle", "arm", "distance", "divides"]);

export type RelationName = keyof typeof RELATIONS;

export interface Relation {
  rel: RelationName;
  args: ObjectId[];
  value?: number;
}

const DEG = 180 / Math.PI;

/** How far a relation is from true, or null when one of its objects does not exist just now. */
export function measure(relation: Relation, at: Shapes): number | null {
  const shapes = relation.args.map((id) => at.get(id) ?? null);
  if (shapes.some((s) => s === null)) return null;
  const s = shapes as Shape[];
  const points = s.map(asPoint);
  switch (relation.rel) {
    case "passes": {
      const p = points[1];
      return p ? offFrom(s[0]!, p.x, p.y) : null;
    }
    case "halves": {
      const [, a, b] = points;
      return a && b ? offFrom(s[0]!, (a.x + b.x) / 2, (a.y + b.y) / 2) : null;
    }
    case "perpendicular":
      return withLines(s, (a, b) => 90 - between(a, b));
    case "parallel":
      return withLines(s, between);
    case "angle":
      return withLines(s, (a, b) => Math.abs(between(a, b) - (relation.value ?? 0)));
    case "arm": {
      const [, v, b] = points;
      return v && b ? offArm(s[0]!, v, b, relation.value ?? 0) : null;
    }
    case "copies": {
      const [, v, b, p, o, q] = points;
      if (!v || !b || !p || !o || !q) return null;
      const wanted = turn([p.x - o.x, p.y - o.y], [q.x - o.x, q.y - o.y]);
      return wanted === null ? null : offArm(s[0]!, v, b, wanted);
    }
    case "apart":
      return withLines(s, (a, b) => (between(a, b) > 1 ? 0 : 99));
    case "divides": {
      const [x, a, b] = points;
      const share = relation.value ?? 0;
      return x && a && b ? Math.hypot(a.x + (b.x - a.x) * share - x.x, a.y + (b.y - a.y) * share - x.y) : null;
    }
    case "bisects": {
      const line = s[0]!;
      const [, p, v, q] = points;
      if (line.k !== "line" || !p || !v || !q) return null;
      const u = unit(p.x - v.x, p.y - v.y);
      const w = unit(q.x - v.x, q.y - v.y);
      if (!u || !w) return null;
      const inner = unit(u[0] + w[0], u[1] + w[1]);
      return inner ? between(line, { ...line, dx: inner[0], dy: inner[1] }) : null;
    }
    case "distance": {
      const [a, b] = points;
      return a && b ? Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - (relation.value ?? 0)) : null;
    }
    case "joins": {
      const line = s[0]!;
      const [, a, b] = points;
      if (line.k !== "line" || !a || !b) return null;
      return Math.max(offDrawn(line, a.x, a.y), offDrawn(line, b.x, b.y));
    }
    case "touches": {
      const [c, l] = s;
      return c?.k === "circle" && l?.k === "line" ? Math.abs(offFrom(l, c.x, c.y) - c.r) : null;
    }
    case "inside": {
      const c = s[0]!;
      const [, a, b, d] = points;
      if (c.k !== "circle" || !a || !b || !d) return null;
      const side = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.sign((q.x - p.x) * (c.y - p.y) - (q.y - p.y) * (c.x - p.x));
      return side(a, b) === side(b, d) && side(b, d) === side(d, a) ? 0 : 99;
    }
  }
}

function withLines(s: Shape[], f: (a: LineShape, b: LineShape) => number): number | null {
  const [a, b] = s;
  return a?.k === "line" && b?.k === "line" ? f(a, b) : null;
}

/** The angle between two lines, 0 to 90 degrees. */
export function between(a: Pick<LineShape, "dx" | "dy">, b: Pick<LineShape, "dx" | "dy">): number {
  const cross = Math.abs(a.dx * b.dy - a.dy * b.dx);
  const dot = Math.abs(a.dx * b.dx + a.dy * b.dy);
  return Math.atan2(cross, dot) * DEG;
}

/** The angle between two directions, 0 to 180 degrees. */
function turn(a: readonly [number, number], b: readonly [number, number]): number | null {
  const [u, w] = [unit(...a), unit(...b)];
  return u && w ? Math.atan2(Math.abs(u[0] * w[1] - u[1] * w[0]), u[0] * w[0] + u[1] * w[1]) * DEG : null;
}

/** Shorter than this (cm) from the corner, a line is a stub and not an arm of the angle. */
const STUB = 0.3;

/** How far the drawn line is from making `wanted` degrees at V with VB, on whichever side of V it is drawn. */
function offArm(line: Shape, v: { x: number; y: number }, b: { x: number; y: number }, wanted: number): number | null {
  if (line.k !== "line") return null;
  const at = (v.x - line.x) * line.dx + (v.y - line.y) * line.dy;
  const sides = [line.max - at > STUB ? 1 : 0, at - line.min > STUB ? -1 : 0].filter((way) => way !== 0);
  const offs = sides.flatMap((way) => turn([line.dx * way, line.dy * way], [b.x - v.x, b.y - v.y]) ?? []).map((angle) => Math.abs(angle - wanted));
  return offs.length ? Math.min(...offs) : null;
}

function unit(x: number, y: number): [number, number] | null {
  const d = Math.hypot(x, y);
  return d < 1e-9 ? null : [x / d, y / d];
}

/** Distance from the whole line or circle an object lies on (a segment counts as its line). */
function offFrom(shape: Shape, x: number, y: number): number {
  if (shape.k === "line") return Math.abs((x - shape.x) * shape.dy - (y - shape.y) * shape.dx);
  if (shape.k === "circle") return Math.abs(Math.hypot(x - shape.x, y - shape.y) - shape.r);
  return Math.hypot(shape.x - x, shape.y - y);
}

/** Distance from the part of the line that is drawn. */
function offDrawn(line: LineShape, x: number, y: number): number {
  const t = (x - line.x) * line.dx + (y - line.y) * line.dy;
  const s = Math.min(line.max, Math.max(line.min, t));
  return Math.hypot(line.x + line.dx * s - x, line.y + line.dy * s - y);
}
