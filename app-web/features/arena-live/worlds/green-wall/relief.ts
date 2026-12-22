import type { Patch } from "@/lib/domain/arena-live/worlds/green-wall";
import { hexOf, middle } from "@/lib/domain/arena-live/worlds/hex";
import { noise2 } from "../../stage/paint";

/** The shape of the ground: dunes, the raised land the villages share, its rocks and its water. No drawing here. */

export const SAND = 0;
export const ROCK = 1;
export const WATER = 2;
/** How far the shared land stands above the desert. */
const SHELF = 0.62;
const POND = 0.74;

const SIZE = 64;
const LATTICE = Float32Array.from({ length: SIZE * SIZE }, (_, i) => noise2(i % SIZE, Math.floor(i / SIZE)));
/** Smooth noise, 0 to 1. Called millions of times a picture, so it is written plainly. */
export function wander(x: number, y: number): number {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  let tx = x - fx;
  let ty = y - fy;
  tx *= tx * (3 - 2 * tx);
  ty *= ty * (3 - 2 * ty);
  const x0 = fx & 63;
  const x1 = (fx + 1) & 63;
  const y0 = (fy & 63) * SIZE;
  const y1 = ((fy + 1) & 63) * SIZE;
  const top = LATTICE[y0 + x0]! * (1 - tx) + LATTICE[y0 + x1]! * tx;
  return top * (1 - ty) + (LATTICE[y1 + x0]! * (1 - tx) + LATTICE[y1 + x1]! * tx) * ty;
}

/** A dune across: a long slope up the windward side, a sharp crest, a short fall behind it. */
function crest(phase: number): number {
  const k = phase - Math.floor(phase);
  return k < 0.72 ? (k / 0.72) ** 1.5 : ((1 - k) / 0.28) ** 1.25;
}

/** The coarse grid's width, in units of ground. */
const GRID = 48;
const ROOT3 = Math.sqrt(3);

export class Relief {
  /** What the last `height` call stood on. */
  what = SAND;
  /** Water only: 0 at the edge of the pond, 1 in the middle. */
  deep = 0;
  onLand = false;
  /** Which patch is where, by column and row. */
  private plots = new Array<Patch | undefined>(32 * 32).fill(undefined);
  private dx = 0;
  private dy = 0;
  /** How far each spot of a coarse grid is from the shared land. */
  private away = new Float32Array(GRID * GRID);

  constructor(tiles: readonly Patch[]) {
    const all = tiles.map((t) => middle(t.id));
    for (const t of tiles) {
      const { q, r } = hexOf(t.id);
      this.plots[(q + 16) * 32 + r + 16] = t;
    }
    for (let i = 0; i < this.away.length; i++) {
      const [x, y] = [(i % GRID) - GRID / 2, Math.floor(i / GRID) - GRID / 2];
      this.away[i] = Math.max(0, Math.sqrt(Math.min(...all.map((m) => (m.x - x) ** 2 + (m.y - y) ** 2))) - 0.9);
    }
  }

  private distance(x: number, y: number): number {
    const gx = x + GRID / 2;
    const gy = y + GRID / 2;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    if (ix < 0 || iy < 0 || ix >= GRID - 1 || iy >= GRID - 1) return 9;
    const tx = gx - ix;
    const ty = gy - iy;
    const i = iy * GRID + ix;
    const a = this.away;
    return (a[i]! * (1 - tx) + a[i + 1]! * tx) * (1 - ty) + (a[i + GRID]! * (1 - tx) + a[i + GRID + 1]! * tx) * ty;
  }

  /** The patch here, leaving how far off its middle this is in `dx` and `dy`. */
  private plot(x: number, y: number): Patch | undefined {
    const fr = y / 1.5;
    const fq = x / ROOT3 - fr / 2;
    let q = Math.round(fq);
    let r = Math.round(fr);
    const s = Math.round(-fq - fr);
    const eq = Math.abs(q - fq);
    const er = Math.abs(r - fr);
    const es = Math.abs(s + fq + fr);
    if (eq > er && eq > es) q = -r - s;
    else if (er > es) r = -q - s;
    this.dx = x - ROOT3 * (q + r / 2);
    this.dy = y - 1.5 * r;
    return q < -16 || q > 15 || r < -16 || r > 15 ? undefined : this.plots[(q + 16) * 32 + r + 16];
  }

  height(x: number, y: number): number {
    this.what = SAND;
    const sway = wander(x * 0.7 + 9, y * 0.7) - 0.5;
    // The edge of the land is worn, not ruled.
    const t = this.plot(x + sway * 0.24, y + (wander(x * 1.3, y * 1.3 + 40) - 0.5) * 0.26);
    const { dx, dy } = this;
    this.onLand = t !== undefined;
    if (!t) {
      // Dunes keep back from the land, and lie lower the further off they are.
      const room = Math.min(1, this.distance(x, y) / 3.4) ** 1.4;
      const big = crest(x * 0.105 + wander(y * 0.13 + 3, x * 0.05) * 2.4 + y * 0.03);
      const swell = wander(x * 0.09 + 20, y * 0.11);
      return (big * (0.3 + swell * 1.7) * room + crest(x * 0.42 + wander(y * 0.4, x * 0.1) * 2) * 0.1);
    }
    const d = Math.sqrt(dx * dx + dy * dy);
    const dune = crest(x * 0.62 + wander(y * 0.5 + 7, x * 0.2) * 2.2) * 0.17;
    const roll = SHELF + wander(x * 0.33 + 5, y * 0.33) * 0.3;
    if (t.home !== undefined) return roll + dune * Math.min(1, d);
    if (t.ground === "sand") return roll + dune;
    // Water and rock sit in a hollow that meets its neighbours' dunes at the edge.
    const rim = Math.max(0, Math.min(1, (d - 0.6) / 0.26));
    if (t.ground === "water") {
      const edge = POND + sway * 0.16;
      if (d < edge) {
        this.what = WATER;
        this.deep = 1 - d / edge;
        return SHELF + 0.02;
      }
      return SHELF + 0.02 + (roll + dune - SHELF - 0.02) * Math.min(1, (d - edge) / Math.max(0.02, 0.86 - edge));
    }
    const seed = hexOf(t.id);
    const lean = noise2(seed.q, seed.r) - 0.5;
    const lump = (cx: number, cy: number, r: number, h: number) => h * Math.sqrt(Math.max(0, 1 - ((dx - cx) ** 2 + (dy - cy) ** 2) / (r * r)));
    const top = Math.max(lump(lean * 0.25, -0.12, 0.62, 1.15), lump(-0.42 - lean * 0.2, 0.18, 0.36, 0.62), lump(0.4 - lean * 0.2, 0.26, 0.34, 0.45));
    if (top <= 0.05) return roll + dune * rim;
    this.what = ROCK;
    return roll + top * (0.92 + wander(x * 5, y * 2) * 0.16);
  }

  /** The height of the shared land here, even a hair past its edge, so a border on the rim does not fall off it. */
  top(x: number, y: number): number {
    const h = this.height(x, y);
    return this.onLand ? h : SHELF + wander(x * 0.33 + 5, y * 0.33) * 0.3 + 0.06;
  }
}
