import { DEPTHS } from "@/lib/domain/arena-live/worlds/bronzes";
import { clamp } from "../../stage/paint";
import type { Frame } from "../../stage/types";

/**
 * Where everything is. The Hud is laid over the scene with the same numbers, so a crew's name sits above its boat.
 * "deck" is the camera at the surface (before and after a game); "sea" is the whole drop, from the boats to the guardian.
 */
export type Camera = "deck" | "sea";

/** Room kept at the left for the sounding line. */
export const lineRoom = (w: number): number => (w < 520 ? 30 : 48);
/** How far down the water the sea bed is. The Hud's stylesheet uses the same share. */
const FLOOR = 0.8;

export interface Layout {
  camera: Camera;
  /** Where the water begins. */
  surface: number;
  /** Where the sea bed begins to rise: the guardian lies on it. */
  floor: number;
  /** Between one depth and the next. */
  step: number;
  /** Middle of each crew's own water. */
  lanes: number[];
  laneW: number;
  /** The width a crew's own things are spread over: never more than looks like one group. */
  u: number;
  /** Size of people and things. */
  s: number;
  boat: number;
  left: number;
  right: number;
}

/** How much of the free height is sky, in px. */
export function skyOf(h: number, camera: Camera): number {
  return camera === "deck" ? h * 0.64 : clamp(h * 0.19, 92, 150);
}

export function layoutOf({ focus: f, h }: Frame, teams: number, camera: Camera, poster: boolean): Layout {
  const surface = f.y + (poster ? clamp(f.h * 0.2, 60, 170) : skyOf(f.h, camera));
  const bottom = camera === "deck" ? Math.max(h, surface + 420) : f.y + f.h;
  const floor = surface + (bottom - surface) * FLOOR;
  const step = (floor - surface) / DEPTHS;
  const left = f.x + (poster || camera === "deck" ? 0 : lineRoom(f.w));
  const laneW = (f.x + f.w - left) / teams;
  const s = clamp(Math.min(step / 112, laneW / 226), 0.3, 1.3);
  return {
    camera, surface, floor, step, laneW, left,
    right: f.x + f.w,
    lanes: Array.from({ length: teams }, (_, i) => left + laneW * (i + 0.5)),
    s,
    u: Math.min(laneW, 290 * s),
    boat: camera === "deck" ? clamp(Math.min(f.h / 330, laneW / 300), 0.4, 1.5) : clamp(Math.min(laneW / 290, (surface - f.y) / 185), 0.34, 1),
  };
}

/** Where a crew floats at a depth, which may be on the way between two. */
export function depthY(l: Layout, depth: number): number {
  return l.surface + l.step * (depth - 0.4);
}

/** The shelf a bronze waits on. */
export function shelfY(l: Layout, depth: number): number {
  return l.surface + l.step * (depth - 0.14);
}

export function shelfX(l: Layout, team: number): number {
  return l.lanes[team]! + l.u * 0.21;
}

export function lineX(l: Layout, team: number): number {
  return l.lanes[team]! - l.u * 0.13;
}

export function netAt(l: Layout, team: number, depth: number): { x: number; y: number } {
  return { x: l.lanes[team]! - l.u * 0.37, y: depthY(l, depth) + l.step * 0.24 };
}
