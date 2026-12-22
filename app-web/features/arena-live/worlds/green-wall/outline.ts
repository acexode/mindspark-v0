import { AROUND, hexId, hexOf, middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import type { Ctx } from "../../stage/types";
import type { Camera } from "./camera";
import type { Relief } from "./relief";

/** The edges of a village's land, walked round and softened, so joined-up patches read as one piece of country. */

export interface Point {
  x: number;
  y: number;
}

/** Corner k of a hexagon; side k runs from corner k to corner k + 1 and faces `AROUND[k]`. */
export function corner(m: Point, k: number, size = 1): Point {
  const a = ((k * 60 - 30) * Math.PI) / 180;
  return { x: m.x + Math.cos(a) * size, y: m.y + Math.sin(a) * size };
}
const key = (p: Point) => `${Math.round(p.x * 50)},${Math.round(p.y * 50)}`;

/** Every loop round these patches, clockwise, a corner at a time. */
export function loops(ids: ReadonlySet<HexId>): Point[][] {
  const from = new Map<string, Array<{ a: Point; b: Point; id: HexId }>>();
  for (const id of ids) {
    const { q, r } = hexOf(id);
    const m = middle(id);
    AROUND.forEach(([dq, dr], k) => {
      if (ids.has(hexId(q + dq, r + dr))) return;
      const side = { a: corner(m, k), b: corner(m, k + 1), id };
      from.set(key(side.a), [...(from.get(key(side.a)) ?? []), side]);
    });
  }
  const out: Point[][] = [];
  for (const start of from.keys()) {
    while (from.get(start)?.length) {
      const loop: Point[] = [];
      let at = start;
      let on: HexId | null = null;
      for (let guard = 0; guard < 900; guard++) {
        const sides = from.get(at);
        if (!sides?.length) break;
        // Where two pieces only touch at a corner, stay with the one we are walking round.
        const i = Math.max(0, sides.findIndex((s) => s.id === on));
        const side = sides.splice(i, 1)[0]!;
        loop.push(side.a);
        on = side.id;
        at = key(side.b);
      }
      if (loop.length > 2) out.push(loop);
    }
  }
  return out;
}

/** Moves a loop inwards by `by`. */
export function shrink(loop: readonly Point[], by: number): Point[] {
  return loop.map((p, i) => {
    const a = loop[(i + loop.length - 1) % loop.length]!;
    const b = loop[(i + 1) % loop.length]!;
    const la = Math.hypot(p.x - a.x, p.y - a.y) || 1;
    const lb = Math.hypot(b.x - p.x, b.y - p.y) || 1;
    // Inward is to the right of the way we are walking.
    const n1 = { x: -(p.y - a.y) / la, y: (p.x - a.x) / la };
    const n2 = { x: -(b.y - p.y) / lb, y: (b.x - p.x) / lb };
    const k = by / Math.max(0.4, 1 + n1.x * n2.x + n1.y * n2.y);
    return { x: p.x + (n1.x + n2.x) * k, y: p.y + (n1.y + n2.y) * k };
  });
}

/** Lays a loop on the ground as a soft line, following the dunes up and down. */
export function trace(ctx: Ctx, loop: readonly Point[], cam: Camera, relief: Relief, lift = 0): void {
  const put = (p: Point) => cam.at(p.x, p.y, relief.top(p.x, p.y) + lift);
  const halfway = (i: number) => {
    const [a, b] = [loop[i % loop.length]!, loop[(i + 1) % loop.length]!];
    return put({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  };
  const start = halfway(loop.length - 1);
  ctx.moveTo(start.x, start.y);
  for (let i = 0; i < loop.length; i++) {
    const p = put(loop[i]!);
    const m = halfway(i);
    ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
  }
  ctx.closePath();
}

/** One patch as a hexagon with its corners just taken off, `size` of its full width. */
export function hexagon(ctx: Ctx, id: HexId, size: number, cam: Camera, relief: Relief, lift = 0): void {
  const m = middle(id);
  const cut = 0.2;
  for (let k = 0; k < 6; k++) {
    const p = corner(m, k, size);
    const [a, b] = [corner(m, k + 5, size), corner(m, k + 1, size)];
    const put = (q: Point) => cam.at(q.x, q.y, relief.top(m.x + (q.x - m.x) * 0.8, m.y + (q.y - m.y) * 0.8) + lift);
    const [s, c, e] = [put({ x: p.x + (a.x - p.x) * cut, y: p.y + (a.y - p.y) * cut }), put(p), put({ x: p.x + (b.x - p.x) * cut, y: p.y + (b.y - p.y) * cut })];
    if (k === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
    ctx.quadraticCurveTo(c.x, c.y, e.x, e.y);
  }
  ctx.closePath();
}
