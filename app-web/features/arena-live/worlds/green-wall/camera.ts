import { middle, type HexId } from "@/lib/domain/arena-live/worlds/hex";
import type { Rect } from "../../stage/types";

export interface Spot {
  x: number;
  y: number;
  /** Pixels to one unit of ground here (a hexagon's side). */
  s: number;
}

/** How much smaller the far edge of the land is than the near one. */
const DEPTH = 0.2;
/** Room kept above the far edge for what stands on it: the shelf, and a tree. */
const CROWN = 0.95;
/** What one unit of height looks like, against one unit across. */
export const RISE = 0.8;

/**
 * Looks down on the land at a slant. The land itself is only a little in perspective, so far patches are as easy to
 * read and to tap as near ones; past its far edge the ground rolls away to a horizon, like the top of a drum.
 */
export class Camera {
  readonly near: number;
  readonly far: number;
  private tilt = 0.62;
  private s = 50;
  private cx = 0;
  private yn = 0;
  private yf = 0;
  /** How fast the ground closes on the horizon past the land. */
  private roll = 0.2;

  constructor(ids: readonly HexId[], room: Rect, readonly horizon: number) {
    const all = ids.map(middle);
    this.near = Math.max(...all.map((m) => m.y)) + 1;
    this.far = Math.min(...all.map((m) => m.y)) - 1;
    const wide = 2 * Math.max(...all.map((m) => (Math.abs(m.x) + 0.87) * this.shrink(m.y)));
    const deep = (this.near - this.far) * (1 - DEPTH / 2);
    this.s = Math.min(room.w / wide, room.h / (deep * 0.5 + CROWN));
    const crown = CROWN * this.s;
    this.tilt = Math.min(0.84, (room.h - crown) / deep / this.s);
    this.cx = room.x + room.w / 2;
    this.yn = room.y + crown + (room.h - crown + this.tilt * this.s * deep) / 2;
    this.yf = this.yn - this.tilt * this.s * deep;
    this.roll = (this.tilt * this.s * (1 - DEPTH)) / Math.max(12, this.yf - horizon);
  }

  private shrink(y: number): number {
    return 1 - (DEPTH * (this.near - y)) / (this.near - this.far);
  }

  scale(y: number): number {
    if (y >= this.far) return this.s * this.shrink(y);
    return this.s * (1 - DEPTH) * Math.exp((y - this.far) * this.roll * 0.62);
  }

  /** Where flat ground at this depth is on the screen. */
  down(y: number): number {
    if (y < this.far) return this.horizon + (this.yf - this.horizon) * Math.exp((y - this.far) * this.roll);
    const u = this.near - y;
    return this.yn - this.tilt * this.s * (u - (DEPTH * u * u) / (2 * (this.near - this.far)));
  }

  at(x: number, y: number, h = 0): Spot {
    const s = this.scale(y);
    return { x: this.cx + x * s, y: this.down(y) - h * s * RISE, s };
  }

  /** The depth whose flat ground is at this height on the screen. */
  depthAt(sy: number): number {
    if (sy < this.yf) return this.far + Math.log(Math.max(1e-6, (sy - this.horizon) / (this.yf - this.horizon))) / this.roll;
    const a = DEPTH / (2 * (this.near - this.far));
    const c = (this.yn - sy) / (this.tilt * this.s);
    return this.near - (1 - Math.sqrt(Math.max(0, 1 - 4 * a * c))) / (2 * a);
  }

  across(sx: number, s: number): number {
    return (sx - this.cx) / s;
  }

  get unit(): number {
    return this.s;
  }
}
