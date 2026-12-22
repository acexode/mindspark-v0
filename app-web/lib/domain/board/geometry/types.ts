/**
 * Exact geometry on the board. A drawing is a list of objects in the order they were made; an object may only be
 * built on objects before it, so the list is its own dependency graph and one pass from top to bottom works out
 * where everything is. Free points hold coordinates; everything else holds only what it is built on.
 *
 * Units are centimetres on the paper, with y pointing up.
 */
export type ObjectId = string;

/** How wide the compasses are open: a length in cm, or "from this point to that one". */
export type Radius = { len: number } | { from: ObjectId; to: ObjectId };

interface Base {
  id: ObjectId;
  /** A letter for a point; other objects are named by their points. */
  label?: string;
  /** Part of a construction task's starting drawing: it can move but never be removed. */
  given?: true;
}

export type FreePoint = Base & { k: "point"; x: number; y: number };
/** A point that slides on a line or circle: `t` is cm along a line from its first point, or an angle on a circle. */
export type Glider = Base & { k: "on"; of: ObjectId; t: number };
/** Where two objects cross. `n` says which of two crossings, by orientation, so it follows a drag without jumping. */
export type Meet = Base & { k: "meet"; a: ObjectId; b: ObjectId; n: 0 | 1 };
export type Midpoint = Base & { k: "mid"; a: ObjectId; b: ObjectId };
export type Straight = Base & { k: "segment" | "ray" | "line"; a: ObjectId; b: ObjectId };
export type Circle = Base & { k: "circle"; c: ObjectId; p: ObjectId };
/** A compass arc. `from` and `to` (radians, anticlockwise) say how much was drawn; without them it is the full circle. */
export type Arc = Base & { k: "arc"; c: ObjectId; r: Radius; from?: number; to?: number };
export type Through = Base & { k: "perp" | "parallel"; p: ObjectId; l: ObjectId };

export type GeoObject = FreePoint | Glider | Meet | Midpoint | Straight | Circle | Arc | Through;
export type GeoKind = GeoObject["k"];

export interface PointShape {
  k: "point";
  x: number;
  y: number;
}
/** A line through (x, y) in unit direction (dx, dy), drawn from `min` to `max` along it (infinite for a full line). */
export interface LineShape {
  k: "line";
  x: number;
  y: number;
  dx: number;
  dy: number;
  min: number;
  max: number;
}
export interface CircleShape {
  k: "circle";
  x: number;
  y: number;
  r: number;
  from?: number;
  to?: number;
}
export type Shape = PointShape | LineShape | CircleShape;

/** Where every object is now. An object that does not exist just now (two circles too far apart) is null. */
export type Shapes = ReadonlyMap<ObjectId, Shape | null>;

export const POINT_KINDS: ReadonlySet<GeoKind> = new Set(["point", "on", "meet", "mid"]);
export const LINE_KINDS: ReadonlySet<GeoKind> = new Set(["segment", "ray", "line", "perp", "parallel"]);
export const CIRCLE_KINDS: ReadonlySet<GeoKind> = new Set(["circle", "arc"]);

export const isPointKind = (o: GeoObject) => POINT_KINDS.has(o.k);
export const isLineKind = (o: GeoObject) => LINE_KINDS.has(o.k);
export const isCircleKind = (o: GeoObject) => CIRCLE_KINDS.has(o.k);
