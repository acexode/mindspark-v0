import type { GeoObject } from "./geometry/types";
import { evaluate, parentsOf } from "./geometry/evaluate";

/** What is kept about construction tasks: one small entry per task the student has opened a step of or finished. */
export interface ConstructionRecord {
  /** Steps looked at since the drawing was last started again. */
  steps: number;
  /** When it was first finished without every step shown: the moment it counted. */
  doneOn?: string;
  /** Finished at least once with all the steps showing. */
  guidedOn?: string;
}
export type ConstructionState = Record<string, ConstructionRecord>;

/** Reads the stored block, dropping anything that is not a record (an imported file is only checked as an object). */
export function readConstructions(raw: unknown): ConstructionState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const day = (v: unknown) => (typeof v === "string" && v.length <= 40 ? v : undefined);
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).flatMap(([id, value]) => {
      if (!value || typeof value !== "object") return [];
      const { steps, doneOn, guidedOn } = value as Record<string, unknown>;
      const record: ConstructionRecord = { steps: typeof steps === "number" && Number.isInteger(steps) && steps >= 0 && steps < 100 ? steps : 0 };
      if (day(doneOn)) record.doneOn = day(doneOn);
      if (day(guidedOn)) record.guidedOn = day(guidedOn);
      return [[id, record] as const];
    }),
  );
}

export function withStepSeen(state: ConstructionState, id: string, step: number): ConstructionState {
  const was = state[id] ?? { steps: 0 };
  return { ...state, [id]: { ...was, steps: Math.max(was.steps, step) } };
}

export function withFreshStart(state: ConstructionState, id: string): ConstructionState {
  return state[id] ? { ...state, [id]: { ...state[id], steps: 0 } } : state;
}

/**
 * A finished task. It counts towards mastery once, and only when the student did part of it alone: with every step
 * shown it was copying, which is a fine way to learn it and the reason to do it once more without them.
 */
export function withFinish(state: ConstructionState, id: string, stepCount: number, day: string): { state: ConstructionState; counts: boolean; guided: boolean } {
  const was = state[id] ?? { steps: 0 };
  const guided = was.steps >= stepCount;
  const counts = !guided && !was.doneOn;
  const next: ConstructionRecord = { ...was, ...(guided ? { guidedOn: was.guidedOn ?? day } : { doneOn: was.doneOn ?? day }) };
  return { state: { ...state, [id]: next }, counts, guided };
}

/**
 * The drawing as the checker may trust it: the task's own objects are put back from the content file with only the
 * places of their movable points taken from the browser, so a changed starting drawing cannot pass.
 */
export function withTrueStart(start: readonly GeoObject[], sent: readonly GeoObject[]): GeoObject[] {
  const theirs = new Map(sent.map((o) => [o.id, o]));
  const mine = new Set(start.map((o) => o.id));
  return [
    ...start.map((o): GeoObject => {
      const at = theirs.get(o.id);
      if (o.k === "point" && at?.k === "point") return { ...o, x: at.x, y: at.y };
      if (o.k === "on" && at?.k === "on") return { ...o, t: at.t };
      return o;
    }),
    ...sent.filter((o) => !mine.has(o.id)).map((o): GeoObject => {
      const mine = { ...o };
      delete mine.given;
      return mine;
    }),
  ];
}

/** The objects one step adds, with the points they need, for drawing faintly on the board. */
export function stepObjects(solution: readonly GeoObject[], start: readonly GeoObject[], adds: readonly string[]): GeoObject[] {
  const have = new Set(start.map((o) => o.id));
  const need = new Set<string>();
  const want = (id: string) => {
    if (have.has(id) || need.has(id)) return;
    need.add(id);
    const o = solution.find((other) => other.id === id);
    if (o) parentsOf(o).forEach(want);
  };
  adds.forEach(want);
  return solution.filter((o) => need.has(o.id));
}

/** The box a finished drawing needs, so the board opens with room for it. Endless lines do not count. */
export function roomFor(objects: readonly GeoObject[]) {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (x: number, y: number) => {
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minY = Math.min(box.minY, y);
    box.maxY = Math.max(box.maxY, y);
  };
  for (const s of evaluate(objects).values()) if (s?.k === "point") add(s.x, s.y);
  return Number.isFinite(box.minX) ? box : null;
}
