import type { SchoolClass } from "@/lib/domain/schools/types";

/** "Move everyone up" at the end of a year: where each class goes, and who stays behind or leaves. */
type ClassPlace = Pick<SchoolClass, "id" | "level" | "arm">;

/** A class id, "leave" for the top class, or "make" for a class of the next level that isn't there yet, with the same arm. */
export type Destination = { kind: "class"; id: string } | { kind: "leave" } | { kind: "make" } | { kind: "stay" };

export interface ClassMove {
  from: string;
  to: Destination;
  /** Place ids of students who stay in this class. */
  repeat: string[];
  /** Place ids of students leaving the school. */
  leave: string[];
}

export const nextLevel = (level: string, levels: readonly string[]): string | null => levels[levels.indexOf(level) + 1] ?? null;

/** Where each class would usually go: the next level's class with the same arm, or its only one, or out of the school from the top. */
export function usualMove(from: ClassPlace, classes: readonly ClassPlace[], levels: readonly string[]): Destination {
  const level = nextLevel(from.level, levels);
  if (!level) return { kind: "leave" };
  const above = classes.filter((c) => c.level === level);
  const same = above.find((c) => c.arm.toLowerCase() === from.arm.toLowerCase()) ?? (above.length === 1 ? above[0] : undefined);
  return same ? { kind: "class", id: same.id } : { kind: "make" };
}

export interface Step {
  from: string;
  ids: string[];
  /** Null: out of the school. */
  to: string | null | "make";
}

/**
 * The changes a plan comes to, or why it can't be done. `lists` are the students in each class now, and every one of them
 * has to be accounted for, so somebody added since the plan was drawn is not left behind unseen.
 */
export function stepsOf(moves: readonly ClassMove[], classes: readonly ClassPlace[], levels: readonly string[], lists: ReadonlyMap<string, readonly string[]>): { ok: true; steps: Step[] } | { ok: false; message: string } {
  const no = (message: string) => ({ ok: false, message }) as const;
  if (new Set(moves.map((m) => m.from)).size !== moves.length) return no("A class is in the plan twice.");
  const steps: Step[] = [];
  for (const move of moves) {
    const from = classes.find((c) => c.id === move.from);
    if (!from) return no("One of the classes is no longer there. Look at the plan again.");
    const here = lists.get(from.id) ?? [];
    const named = [...move.repeat, ...move.leave];
    if (new Set(named).size !== named.length) return no("Someone is marked both to repeat and to leave.");
    if (named.some((id) => !here.includes(id))) return no("The class lists have changed since you opened this page. Open it again to see them as they are now.");
    const rest = here.filter((id) => !named.includes(id));
    if (move.leave.length > 0) steps.push({ from: from.id, ids: move.leave, to: null });
    if (rest.length === 0 || move.to.kind === "stay") continue;
    if (move.to.kind === "class") {
      const to = classes.find((c) => c.id === (move.to as { id: string }).id);
      if (!to) return no("One of the classes is no longer there. Look at the plan again.");
      if (to.id === from.id) return no("A class can't move into itself.");
      if (to.level !== nextLevel(from.level, levels)) return no("A class can only move up one level at a time.");
      steps.push({ from: from.id, ids: rest, to: to.id });
    } else if (move.to.kind === "make") {
      if (!nextLevel(from.level, levels)) return no("There is no level above the top one.");
      steps.push({ from: from.id, ids: rest, to: "make" });
    } else {
      if (nextLevel(from.level, levels)) return no("Only the top level leaves together. Tick the students who are leaving.");
      steps.push({ from: from.id, ids: rest, to: null });
    }
  }
  return { ok: true, steps };
}
