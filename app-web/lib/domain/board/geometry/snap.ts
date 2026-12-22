import { crossings, distanceTo, onArc, parameterOf } from "./evaluate";
import type { NewObject } from "./build";
import { isPointKind, type GeoObject, type ObjectId, type Shapes } from "./types";

/**
 * What a press at a place means: the point already there, the crossing there (which becomes an exact meeting
 * point), a place on a line or circle, or bare paper. Exactness comes from here: a student who aims at a crossing
 * gets the crossing, not a dot drawn near it.
 */
export type Snap =
  | { kind: "point"; id: ObjectId; x: number; y: number }
  | { kind: "meet"; make: NewObject; x: number; y: number }
  | { kind: "on"; make: NewObject; x: number; y: number }
  | { kind: "free"; make: NewObject; x: number; y: number };

export function snapAt(objects: readonly GeoObject[], shapes: Shapes, x: number, y: number, reach: number): Snap {
  let point: Snap | null = null;
  let best = reach;
  for (const o of objects) {
    const s = shapes.get(o.id);
    if (!isPointKind(o) || s?.k !== "point") continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d <= best) {
      best = d;
      point = { kind: "point", id: o.id, x: s.x, y: s.y };
    }
  }
  if (point) return point;

  const near = objects.filter((o) => {
    const s = shapes.get(o.id);
    return s && s.k !== "point" && distanceTo(s, x, y) <= reach;
  });

  let meet: Snap | null = null;
  best = reach * 1.2;
  for (let i = 0; i < near.length; i += 1) {
    for (let j = i + 1; j < near.length; j += 1) {
      const a = shapes.get(near[i]!.id)!;
      const b = shapes.get(near[j]!.id)!;
      crossings(a, b).forEach((p, n) => {
        if (!p) return;
        const drawn = [a, b].every((s) => s.k !== "circle" || onArc(s, Math.atan2(p.y - s.y, p.x - s.x)));
        const d = Math.hypot(p.x - x, p.y - y);
        if (drawn && d <= best) {
          best = d;
          meet = { kind: "meet", make: { k: "meet", a: near[i]!.id, b: near[j]!.id, n: n as 0 | 1 }, x: p.x, y: p.y };
        }
      });
    }
  }
  if (meet) return meet;

  const host = near.sort((p, q) => distanceTo(shapes.get(p.id)!, x, y) - distanceTo(shapes.get(q.id)!, x, y))[0];
  const shape = host && shapes.get(host.id);
  if (host && shape && shape.k !== "point") {
    const t = parameterOf(shape, x, y);
    const at = shape.k === "circle" ? { x: shape.x + shape.r * Math.cos(t), y: shape.y + shape.r * Math.sin(t) } : { x: shape.x + shape.dx * t, y: shape.y + shape.dy * t };
    return { kind: "on", make: { k: "on", of: host.id, t }, ...at };
  }
  return { kind: "free", make: { k: "point", x, y }, x, y };
}

/** The topmost object at a place; points win over what passes under them. */
export function objectAt(objects: readonly GeoObject[], shapes: Shapes, x: number, y: number, reach: number): GeoObject | null {
  const hits = objects.filter((o) => {
    const s = shapes.get(o.id);
    return s && distanceTo(s, x, y) <= reach * (isPointKind(o) ? 1.4 : 1);
  });
  return hits.find(isPointKind) ?? hits.at(-1) ?? null;
}
