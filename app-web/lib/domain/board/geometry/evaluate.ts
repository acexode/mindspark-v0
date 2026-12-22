import type { CircleShape, GeoObject, LineShape, ObjectId, PointShape, Radius, Shape, Shapes } from "./types";

/** Two points closer than this (cm) are the same point: no line can be drawn through them. */
const SAME = 1e-9;
/** How far past the end of a segment or ray a crossing may be and still count (rounding only). */
const SLACK = 1e-7;

/** What an object is built on, in order. Empty for a free point. */
export function parentsOf(o: GeoObject): ObjectId[] {
  switch (o.k) {
    case "point":
      return [];
    case "on":
      return [o.of];
    case "circle":
      return [o.c, o.p];
    case "arc":
      return "len" in o.r ? [o.c] : [o.c, o.r.from, o.r.to];
    case "perp":
    case "parallel":
      return [o.p, o.l];
    default:
      return [o.a, o.b];
  }
}

export function evaluate(objects: readonly GeoObject[]): Shapes {
  const shapes = new Map<ObjectId, Shape | null>();
  for (const o of objects) shapes.set(o.id, shapeOf(o, shapes));
  return shapes;
}

function shapeOf(o: GeoObject, at: Shapes): Shape | null {
  const point = (id: ObjectId) => asPoint(at.get(id));
  switch (o.k) {
    case "point":
      return { k: "point", x: o.x, y: o.y };
    case "on": {
      const host = at.get(o.of);
      if (!host || host.k === "point") return null;
      return pointAt(host, o.t);
    }
    case "meet": {
      const a = at.get(o.a);
      const b = at.get(o.b);
      return a && b ? (crossings(a, b)[o.n] ?? null) : null;
    }
    case "mid": {
      const a = point(o.a);
      const b = point(o.b);
      return a && b ? { k: "point", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
    }
    case "segment":
    case "ray":
    case "line": {
      const a = point(o.a);
      const b = point(o.b);
      if (!a || !b) return null;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < SAME) return null;
      const min = o.k === "line" ? -Infinity : 0;
      const max = o.k === "segment" ? length : Infinity;
      return { k: "line", x: a.x, y: a.y, dx: (b.x - a.x) / length, dy: (b.y - a.y) / length, min, max };
    }
    case "circle": {
      const c = point(o.c);
      const p = point(o.p);
      if (!c || !p) return null;
      const r = Math.hypot(p.x - c.x, p.y - c.y);
      return r < SAME ? null : { k: "circle", x: c.x, y: c.y, r };
    }
    case "arc": {
      const c = point(o.c);
      const r = radiusOf(o.r, at);
      return c && r !== null && r > SAME ? { k: "circle", x: c.x, y: c.y, r, from: o.from, to: o.to } : null;
    }
    case "perp":
    case "parallel": {
      const p = point(o.p);
      const l = at.get(o.l);
      if (!p || !l || l.k !== "line") return null;
      const [dx, dy] = o.k === "perp" ? [-l.dy, l.dx] : [l.dx, l.dy];
      return { k: "line", x: p.x, y: p.y, dx, dy, min: -Infinity, max: Infinity };
    }
  }
}

export function radiusOf(r: Radius, at: Shapes): number | null {
  if ("len" in r) return r.len;
  const a = asPoint(at.get(r.from));
  const b = asPoint(at.get(r.to));
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : null;
}

export function asPoint(shape: Shape | null | undefined): PointShape | null {
  return shape?.k === "point" ? shape : null;
}

/** The point `t` cm along a line, or at angle `t` on a circle; kept on the drawn part of a segment or ray. */
export function pointAt(host: LineShape | CircleShape, t: number): PointShape {
  if (host.k === "circle") return { k: "point", x: host.x + host.r * Math.cos(t), y: host.y + host.r * Math.sin(t) };
  const s = Math.min(host.max, Math.max(host.min, t));
  return { k: "point", x: host.x + host.dx * s, y: host.y + host.dy * s };
}

/** The `t` of the place on a line or circle nearest to a point (the inverse of `pointAt`). */
export function parameterOf(host: LineShape | CircleShape, x: number, y: number): number {
  if (host.k === "circle") return Math.atan2(y - host.y, x - host.x);
  const t = (x - host.x) * host.dx + (y - host.y) * host.dy;
  return Math.min(host.max, Math.max(host.min, t));
}

/**
 * Where two shapes cross: always the same crossing in the same place of the pair, so a drag never swaps them.
 * Line and circle: first and second along the line's direction. Two circles: left then right of the way from the
 * first centre to the second. A crossing off the end of a segment is null; an arc counts as its whole circle, since
 * a compass arc is swept only as far as it is needed.
 */
export function crossings(a: Shape, b: Shape): [PointShape | null, PointShape | null] {
  if (a.k === "line" && b.k === "line") return [lineLine(a, b), null];
  if (a.k === "line" && b.k === "circle") return lineCircle(a, b);
  if (a.k === "circle" && b.k === "line") return lineCircle(b, a);
  if (a.k === "circle" && b.k === "circle") return circleCircle(a, b);
  return [null, null];
}

const within = (l: LineShape, t: number) => t >= l.min - SLACK && t <= l.max + SLACK;

function lineLine(a: LineShape, b: LineShape): PointShape | null {
  const cross = a.dx * b.dy - a.dy * b.dx;
  if (Math.abs(cross) < 1e-10) return null;
  const t = ((b.x - a.x) * b.dy - (b.y - a.y) * b.dx) / cross;
  const s = ((b.x - a.x) * a.dy - (b.y - a.y) * a.dx) / cross;
  return within(a, t) && within(b, s) ? { k: "point", x: a.x + a.dx * t, y: a.y + a.dy * t } : null;
}

function lineCircle(l: LineShape, c: CircleShape): [PointShape | null, PointShape | null] {
  const along = (c.x - l.x) * l.dx + (c.y - l.y) * l.dy;
  const away = (c.x - l.x) * l.dy - (c.y - l.y) * l.dx;
  const under = c.r * c.r - away * away;
  if (under < -1e-9 * Math.max(1, c.r * c.r)) return [null, null];
  const half = Math.sqrt(Math.max(0, under));
  const at = (t: number): PointShape | null => (within(l, t) ? { k: "point", x: l.x + l.dx * t, y: l.y + l.dy * t } : null);
  return [at(along - half), at(along + half)];
}

function circleCircle(a: CircleShape, b: CircleShape): [PointShape | null, PointShape | null] {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d < SAME) return [null, null];
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  const along = (d * d + a.r * a.r - b.r * b.r) / (2 * d);
  const under = a.r * a.r - along * along;
  if (under < -1e-9 * Math.max(1, a.r * a.r)) return [null, null];
  const h = Math.sqrt(Math.max(0, under));
  const mx = a.x + ux * along;
  const my = a.y + uy * along;
  return [
    { k: "point", x: mx - uy * h, y: my + ux * h },
    { k: "point", x: mx + uy * h, y: my - ux * h },
  ];
}

/** Whether an angle lies on the drawn part of an arc (always true for a full circle). */
export function onArc(c: CircleShape, angle: number, slack = 0.06): boolean {
  if (c.from === undefined || c.to === undefined) return true;
  const turn = Math.PI * 2;
  const span = c.to - c.from;
  if (span >= turn - 1e-6) return true;
  const rel = (((angle - c.from) % turn) + turn) % turn;
  return rel <= span + slack || rel >= turn - slack;
}

export function distanceTo(shape: Shape, x: number, y: number): number {
  if (shape.k === "point") return Math.hypot(shape.x - x, shape.y - y);
  if (shape.k === "line") {
    const p = pointAt(shape, parameterOf(shape, x, y));
    return Math.hypot(p.x - x, p.y - y);
  }
  const angle = Math.atan2(y - shape.y, x - shape.x);
  if (onArc(shape, angle)) return Math.abs(Math.hypot(x - shape.x, y - shape.y) - shape.r);
  const ends = [shape.from ?? 0, shape.to ?? 0].map((t) => pointAt(shape, t));
  return Math.min(...ends.map((p) => Math.hypot(p.x - x, p.y - y)));
}
