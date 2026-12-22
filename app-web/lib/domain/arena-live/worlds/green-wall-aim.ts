import { around, middle, type HexId } from "./hex";
import type { Patch } from "./green-wall";

/** Where a village can plant next, which place is best, and how to move from one to another with the arrow keys. */

export type Land = ReadonlyMap<HexId, Patch>;
export const SPRING = 3;

export const landOf = (tiles: readonly Patch[]): Land => new Map(tiles.map((t) => [t.id, t]));
export const worthOf = (t: Patch) => (t.ground === "water" ? SPRING : 1);

export function friends(land: Land, id: HexId, team: number): number {
  return around(id).filter((n) => land.get(n)?.team === team).length;
}

/** Fewer than two of its own beside it: the next sandstorm takes it. */
export function lonely(land: Land, t: Patch): boolean {
  return t.team !== undefined && t.home === undefined && friends(land, t.id, t.team) < 2;
}

export function canAim(land: Land, id: HexId, team: number): boolean {
  const t = land.get(id);
  if (!t || t.ground === "rock" || t.home !== undefined) return false;
  if (t.team === team) return Boolean(t.hurt);
  return friends(land, id, team) > 0;
}

export function aims(land: Land, team: number): Patch[] {
  return [...land.values()].filter((t) => canAim(land, t.id, team));
}

/** Higher is wiser: joined up first, water when it is near, and a rival's patch when it is already trampled. */
function sense(land: Land, t: Patch, team: number): number {
  const near = Math.min(3, friends(land, t.id, team));
  if (t.team === team) return 2.2 + worthOf(t);
  const rival = t.team !== undefined;
  const m = middle(t.id);
  return near + (worthOf(t) - 1) * 0.9 + (rival ? (t.hurt ? 1.4 : -1.1) : 0) - Math.hypot(m.x, m.y) * 0.04;
}

/** Best first. Places a teammate is already on count for less, so a village spreads out. */
export function ranked(land: Land, team: number, taken: readonly HexId[] = []): Patch[] {
  const mark = (t: Patch) => sense(land, t, team) - (taken.includes(t.id) ? 2.5 : 0);
  return aims(land, team)
    .map((t) => ({ t, k: mark(t) }))
    .sort((a, b) => b.k - a.k || (a.t.id < b.t.id ? -1 : 1))
    .map((x) => x.t);
}

export type Way = "left" | "right" | "up" | "down";
const WAYS: Record<Way, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

/** The next place in that direction: the nearest one that is more that way than any other. */
export function stepAim(land: Land, team: number, from: HexId, way: Way): HexId | null {
  const [dx, dy] = WAYS[way];
  const a = middle(from);
  let best: { id: HexId; cost: number } | null = null;
  for (const t of aims(land, team)) {
    if (t.id === from) continue;
    const b = middle(t.id);
    const [x, y] = [b.x - a.x, b.y - a.y];
    const along = x * dx + y * dy;
    const aside = Math.abs(x * dy) + Math.abs(y * dx);
    if (along <= 0.1 || aside > along * 2.2) continue;
    const cost = along + aside * 1.6;
    if (!best || cost < best.cost) best = { id: t.id, cost };
  }
  return best?.id ?? null;
}

const COMPASS = ["east", "south east", "south", "south west", "west", "north west", "north", "north east"];
/** Which way a place lies from another, in words. */
export function wayTo(from: HexId, to: HexId): string {
  const [a, b] = [middle(from), middle(to)];
  return COMPASS[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8]!;
}
