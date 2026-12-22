import { evaluate, parameterOf, parentsOf } from "./evaluate";
import { isPointKind, type GeoObject, type ObjectId } from "./types";

/** Making, moving and removing exact objects. Every function returns a new list; the given one is never changed. */
export const MAX_OBJECTS = 200;

export function nextId(objects: readonly GeoObject[]): ObjectId {
  let n = objects.length + 1;
  const used = new Set(objects.map((o) => o.id));
  while (used.has(`g${n}`)) n += 1;
  return `g${n}`;
}

/** A, B, C … Z, then A1, B1 …: the first letter not on the board. */
export function nextLabel(objects: readonly GeoObject[]): string {
  const used = new Set(objects.map((o) => o.label).filter(Boolean));
  for (let round = 0; ; round += 1) {
    for (let i = 0; i < 26; i += 1) {
      const label = `${String.fromCharCode(65 + i)}${round === 0 ? "" : round}`;
      if (!used.has(label)) return label;
    }
  }
}

export type NewObject = GeoObject extends infer O ? (O extends GeoObject ? Omit<O, "id"> : never) : never;

export interface Added {
  objects: GeoObject[];
  id: ObjectId;
}

/** Adds one object (a point gets the next letter), or returns the same one when it is already on the board. */
export function addObject(objects: readonly GeoObject[], made: NewObject): Added {
  const same = findSame(objects, made);
  if (same) return { objects: [...objects], id: same.id };
  const id = nextId(objects);
  const point = made.k === "point" || made.k === "on" || made.k === "meet" || made.k === "mid";
  const object = { ...made, id, ...(point && !made.label ? { label: nextLabel(objects) } : {}) } as GeoObject;
  return { objects: [...objects, object], id };
}

const pair = (a: string, b: string) => [a, b].sort().join("|");

/** The same crossing, line or circle made twice is one object, not two on top of each other. */
function findSame(objects: readonly GeoObject[], made: NewObject): GeoObject | null {
  if (made.k === "point" || made.k === "on") return null;
  return (
    objects.find((o) => {
      if (o.k !== made.k) return false;
      if (o.k === "meet" && made.k === "meet") return o.a === made.a && o.b === made.b && o.n === made.n;
      if (o.k === "mid" && made.k === "mid") return pair(o.a, o.b) === pair(made.a, made.b);
      if ((o.k === "segment" || o.k === "line") && (made.k === "segment" || made.k === "line")) return pair(o.a, o.b) === pair(made.a, made.b);
      if (o.k === "ray" && made.k === "ray") return o.a === made.a && o.b === made.b;
      if (o.k === "circle" && made.k === "circle") return o.c === made.c && o.p === made.p;
      if ((o.k === "perp" || o.k === "parallel") && (made.k === "perp" || made.k === "parallel")) return o.p === made.p && o.l === made.l;
      return false;
    }) ?? null
  );
}

/** Everything built on an object, directly or through others (the object itself not included). */
export function dependentsOf(objects: readonly GeoObject[], id: ObjectId): Set<ObjectId> {
  const found = new Set<ObjectId>();
  for (const o of objects) if (parentsOf(o).some((p) => p === id || found.has(p))) found.add(o.id);
  return found;
}

/** Removes objects with everything built on them. A task's own objects stay. */
export function removeObjects(objects: readonly GeoObject[], ids: Iterable<ObjectId>): GeoObject[] {
  const gone = new Set<ObjectId>();
  for (const id of ids) {
    if (objects.find((o) => o.id === id)?.given) continue;
    gone.add(id);
    for (const d of dependentsOf(objects, id)) gone.add(d);
  }
  return objects.filter((o) => o.given || !gone.has(o.id));
}

/** Moves a point to (or as near as its line or circle allows to) a place. Built points do not move on their own. */
export function movePoint(objects: readonly GeoObject[], id: ObjectId, x: number, y: number): GeoObject[] {
  const target = objects.find((o) => o.id === id);
  if (!target) return [...objects];
  if (target.k === "point") return objects.map((o) => (o.id === id ? { ...target, x, y } : o));
  if (target.k === "on") {
    const host = evaluate(objects).get(target.of);
    if (!host || host.k === "point") return [...objects];
    return objects.map((o) => (o.id === id ? { ...target, t: parameterOf(host, x, y) } : o));
  }
  return [...objects];
}

export const canMove = (o: GeoObject) => o.k === "point" || o.k === "on";

export function renamePoint(objects: readonly GeoObject[], id: ObjectId, label: string): GeoObject[] {
  const clean = label.trim().slice(0, 3);
  if (!clean || objects.some((o) => o.id !== id && o.label === clean)) return [...objects];
  return objects.map((o) => (o.id === id && isPointKind(o) ? { ...o, label: clean } : o));
}

/** Every object's parents come before it and are of a kind it can be built on. Null when sound, or what is wrong. */
export function structureProblem(objects: readonly GeoObject[]): string | null {
  const seen = new Map<ObjectId, GeoObject>();
  for (const o of objects) {
    if (seen.has(o.id)) return `${o.id} appears twice`;
    for (const parent of parentsOf(o)) if (!seen.has(parent)) return `${o.id} is built on ${parent}, which is not before it`;
    const needsPoints = o.k === "mid" || o.k === "segment" || o.k === "ray" || o.k === "line" || o.k === "circle" || o.k === "arc";
    if (needsPoints && parentsOf(o).some((p) => !isPointKind(seen.get(p)!))) return `${o.id} must be built on points`;
    if ((o.k === "perp" || o.k === "parallel") && (!isPointKind(seen.get(o.p)!) || isPointKind(seen.get(o.l)!))) return `${o.id} needs a point and a line`;
    if ((o.k === "meet" || o.k === "on") && parentsOf(o).some((p) => isPointKind(seen.get(p)!))) return `${o.id} must be on lines or circles`;
    seen.set(o.id, o);
  }
  return null;
}
