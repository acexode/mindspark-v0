import { seededRng, shuffled } from "@/lib/domain/utme/random";

/**
 * The Green Wall's land: hexagons in rows (points up), named by their axial coordinates, "q,r". Every map is
 * symmetrical, so each village starts with the same ground to its left, its right and its back.
 */
export type HexId = string;
export interface Hex {
  q: number;
  r: number;
}

export const hexId = (q: number, r: number): HexId => `${q},${r}`;
export function hexOf(id: HexId): Hex {
  const [q, r] = id.split(",").map(Number);
  return { q: q!, r: r! };
}

/** Clockwise from the east, the order the edges are drawn in. */
export const AROUND: ReadonlyArray<readonly [number, number]> = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];

export function around(id: HexId): HexId[] {
  const { q, r } = hexOf(id);
  return AROUND.map(([dq, dr]) => hexId(q + dq, r + dr));
}

/** The middle of a hexagon with sides of 1: x to the east, y to the south. */
export function middle(id: HexId): { x: number; y: number } {
  const { q, r } = hexOf(id);
  return { x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r };
}

export function apart(a: HexId, b: HexId): number {
  const [m, n] = [hexOf(a), hexOf(b)];
  return Math.max(Math.abs(m.q - n.q), Math.abs(m.r - n.r), Math.abs(m.q + m.r - n.q - n.r));
}

export type Ground = "sand" | "rock" | "water";
export interface Plot {
  id: HexId;
  ground: Ground;
  /** The village that lives here. */
  home?: number;
}

type Turn = (h: Hex) => Hex;
interface Shape {
  /** For each row, how far it reaches either side of the middle, in columns. */
  has: (h: Hex) => boolean;
  /** How to get from the first village's view of the land to each of the others'. */
  turns: Turn[];
  home: Hex;
  rocks: number;
  springs: number;
}

const same: Turn = (h) => h;
const half: Turn = ({ q, r }) => ({ q: -q, r: -r });
const third: Turn = ({ q, r }) => ({ q: r, r: -q - r });
const flipX: Turn = ({ q, r }) => ({ q: -q - r, r });
const flipY: Turn = ({ q, r }) => ({ q: q + r, r: -r });

const column = ({ q, r }: Hex) => Math.abs(q + r / 2);
/** A rounded block of rows, all as wide as each other but the first and last. */
const block = (rows: number, wide: number) => (h: Hex) => Math.abs(h.r) <= rows && column(h) <= (Math.abs(h.r) === rows ? wide - 1 : wide);

const SHAPES: Record<number, Shape> = {
  2: { has: block(3, 4), turns: [same, half], home: { q: -3, r: 0 }, rocks: 2, springs: 1 },
  3: {
    // A round land that swells out behind each village.
    has: (h) => {
      const d = apart(hexId(h.q, h.r), "0,0");
      if (d < 5) return true;
      return d === 5 && [h, third(h), third(third(h))].some((t) => t.r === 5 && t.q >= -4 && t.q <= -1);
    },
    turns: [same, third, (h) => third(third(h))],
    home: { q: -2, r: -2 },
    rocks: 2,
    springs: 1,
  },
  4: { has: block(4, 4), turns: [same, flipX, flipY, half], home: { q: -2, r: -2 }, rocks: 2, springs: 1 },
};

/** Everything a village could walk to, so that no rock ever cuts the land in two. */
function reach(from: HexId, open: ReadonlySet<HexId>): number {
  const seen = new Set([from]);
  const queue = [from];
  for (let id = queue.pop(); id; id = queue.pop()) {
    for (const n of around(id)) {
      if (!open.has(n) || seen.has(n)) continue;
      seen.add(n);
      queue.push(n);
    }
  }
  return seen.size;
}

/** The land for this many villages. The same seed always gives the same land, so the lobby shows the one you will play. */
export function layLand(teams: number, seed: string): Plot[] {
  const shape = SHAPES[teams] ?? SHAPES[4]!;
  const all: Hex[] = [];
  for (let r = -6; r <= 6; r++) for (let q = -9; q <= 9; q++) if (shape.has({ q, r })) all.push({ q, r });
  const ids = new Set(all.map((h) => hexId(h.q, h.r)));
  const homes = shape.turns.map((t) => t(shape.home)).map((h) => hexId(h.q, h.r));
  const orbit = (h: Hex) => [...new Set(shape.turns.map((t) => t(h)).map((t) => hexId(t.q, t.r)))];
  const clear = (id: HexId, by: number) => Math.min(...homes.map((h) => apart(id, h))) >= by;

  const rng = seededRng(`land:${teams}:${seed}`);
  const ground = new Map<HexId, Ground>([["0,0", "water"]]);
  const place = (what: Ground, many: number, fits: (id: HexId, set: HexId[]) => boolean) => {
    let left = many;
    for (const h of shuffled(all, rng)) {
      if (left === 0) return;
      const set = orbit(h);
      if (set.length < shape.turns.length || !set.every((id) => ids.has(id) && !ground.has(id) && fits(id, set))) continue;
      const open = new Set([...ids].filter((id) => ground.get(id) !== "rock" && !(what === "rock" && set.includes(id))));
      if (reach(homes[0]!, open) !== open.size) continue;
      set.forEach((id) => ground.set(id, what));
      left -= 1;
    }
  };
  const alone = (id: HexId, set: HexId[]) => !around(id).some((n) => ground.has(n) || set.includes(n));
  place("water", shape.springs, (id, set) => clear(id, 2) && alone(id, set) && apart(id, "0,0") > 1);
  place("rock", shape.rocks, (id, set) => clear(id, 2) && alone(id, set));

  return all.map((h) => {
    const id = hexId(h.q, h.r);
    const home = homes.indexOf(id);
    return { id, ground: ground.get(id) ?? "sand", ...(home === -1 ? {} : { home }) };
  });
}
