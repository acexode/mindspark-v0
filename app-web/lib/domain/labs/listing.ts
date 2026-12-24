import { bestByLab } from "./state";
import type { LabState } from "./types";

/** Where the student is with a practical. One begun again after a finish is under way, and still shows its best. */
export type LabProgress = "active" | "new" | "done";

interface Listed {
  id: string;
  title: string;
  subtopicIds: readonly string[];
}

export interface LabEntry<L> {
  lab: L;
  progress: LabProgress;
  /** The best finished attempt, percent. */
  best: number | null;
}

export interface LabGroup<L> {
  topicId: string;
  name: string;
  entries: LabEntry<L>[];
  /** Every practical in the group is done. */
  done: boolean;
}

export interface TopicOrder {
  id: string;
  name: string;
  order: number;
  subtopics: ReadonlyArray<{ id: string }>;
}

function entriesOf<L extends Listed>(labs: readonly L[], state: LabState): LabEntry<L>[] {
  const best = bestByLab(state);
  return labs.map((lab) => {
    const done = best.get(lab.id);
    return { lab, progress: state.active[lab.id] ? "active" : done ? "done" : "new", best: done?.percent ?? null };
  });
}

const byTitle = (a: LabEntry<Listed>, b: LabEntry<Listed>) => a.lab.title.localeCompare(b.lab.title, "en");

/**
 * A subject's practicals under the topic each belongs to (that of its first subtopic), topics in teaching order and
 * practicals in lesson order inside them. A practical whose topic is not in the list is left for a last group.
 */
export function groupLabs<L extends Listed>(labs: readonly L[], state: LabState, topics: readonly TopicOrder[]): LabGroup<L>[] {
  const groups = new Map<string, LabGroup<L>>();
  const place = new Map<string, number>();
  for (const topic of [...topics].sort((a, b) => a.order - b.order)) {
    groups.set(topic.id, { topicId: topic.id, name: topic.name, entries: [], done: false });
    topic.subtopics.forEach((s, i) => place.set(s.id, i));
  }
  const rest: LabGroup<L> = { topicId: "", name: "More practicals", entries: [], done: false };
  for (const entry of entriesOf(labs, state)) (groups.get(entry.lab.subtopicIds[0].split(".").slice(0, 3).join(".")) ?? rest).entries.push(entry);
  const at = (e: LabEntry<L>) => place.get(e.lab.subtopicIds[0]) ?? Number.MAX_SAFE_INTEGER;
  return [...groups.values(), rest]
    .filter((g) => g.entries.length > 0)
    .map((g) => ({ ...g, entries: g.entries.sort((a, b) => at(a) - at(b) || byTitle(a, b)), done: g.entries.every((e) => e.progress === "done") }));
}

const FIRST: Record<LabProgress, number> = { active: 0, new: 1, done: 2 };

/** A few practicals on one topic's page: under way first, then not started, then done. */
export function unfinishedFirst<L extends Listed>(labs: readonly L[], state: LabState): LabEntry<L>[] {
  return entriesOf(labs, state).sort((a, b) => FIRST[a.progress] - FIRST[b.progress] || byTitle(a, b));
}

/** The practical to go back to: the one begun last, if any is under way. */
export function lastBegun<L extends Listed>(labs: readonly L[], state: LabState): L | null {
  const open = labs.filter((l) => state.active[l.id]);
  return open.sort((a, b) => state.active[b.id].startedAt.localeCompare(state.active[a.id].startedAt))[0] ?? null;
}
