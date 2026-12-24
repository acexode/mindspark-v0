import { getRecord, type MasteryMap, type MasteryRecord } from "@/lib/domain/mastery/mastery";
import { inCourseOrder, nodeLabel, taughtByClass, type KnowledgeGraph } from "./graph";

/**
 * Why am I stuck? Looks back through what a subtopic builds on for a weaker or untested ancestor.
 * Breadth-first, at most three steps back; at most two suggestions, each with its reason. Pure.
 */

export const ROOT_CAUSE_DEPTH = 3;
export const MAX_ROOT_CAUSES = 2;
/** An ancestor below this is a candidate: it is not yet proficient. */
export const WEAK_BELOW = 65;
/** A subtopic is "low mastery" (offer Why am I stuck?) below this, once answered at least this often. */
export const STUCK_BELOW = 40;
export const STUCK_MIN_EVIDENCE = 2;
/** A suggestion is strong enough for Home when the ancestor is this weak on this much evidence. */
export const STRONG_BELOW = 50;
export const STRONG_MIN_EVIDENCE = 3;
/** Answers after which a score counts as fully established. */
const FULL_EVIDENCE = 6;
/** Nearer ancestors matter more: one step back, two, three. */
const DEPTH_WEIGHT = [1, 0.8, 0.6] as const;
/** An ancestor never seen at all is a fair suspect, but weaker than one with low marks. */
const UNTESTED_WEIGHT = 0.35;
/** The placement check judged the student past it, so it is a weaker suspect still, but the check can be wrong. */
const PLACED_PAST_WEIGHT = 0.2;

export interface RootCauseInput {
  mastery: MasteryMap;
  /** Subtopics the student has opened or answered: an untested ancestor counts only if never seen. */
  seen: ReadonlySet<string>;
  /** Subtopics the placement check put the student past and that they have never answered on. */
  placedPast?: ReadonlySet<string>;
  /** Secondary: only subtopics this class has been taught are suggested. */
  studentClass?: string;
}

export interface RootCause {
  subtopicId: string;
  /** For `subtopicId`: the target it was found for. */
  targetId: string;
  kind: "weak" | "untested";
  /** Untested because the placement check took the student past it. */
  placedPast: boolean;
  /** Steps back from the target (1 = a direct prerequisite). */
  depth: number;
  /** Subtopics between the cause and the target, nearest the cause first. */
  via: string[];
  score: number;
  evidenceCount: number;
  priority: number;
  /** Weak on enough answers to put on Home without being asked. */
  strong: boolean;
  /** Found through edges inferred from course order, not listed prerequisites. */
  courseOrder: boolean;
  reason: string;
}

/** Whether to offer Why am I stuck? for this record. */
export function isStuck(record: MasteryRecord): boolean {
  return record.evidenceCount >= STUCK_MIN_EVIDENCE && record.score < STUCK_BELOW;
}

export function rootCauses(graph: KnowledgeGraph, input: RootCauseInput, targetId: string): RootCause[] {
  if (!graph.nodes.has(targetId)) return [];
  const found: RootCause[] = [];
  const reached = new Map<string, string[]>([[targetId, []]]); // id → path from the target's parent back to it
  let frontier = [targetId];

  for (let depth = 1; depth <= ROOT_CAUSE_DEPTH && frontier.length > 0; depth++) {
    const next: string[] = [];
    for (const id of frontier) {
      const parents = [...(graph.parents.get(id) ?? [])].sort((a, b) => a.from.localeCompare(b.from));
      for (const edge of parents) {
        if (reached.has(edge.from)) continue;
        const path = [...reached.get(id)!, ...(id === targetId ? [] : [id])];
        reached.set(edge.from, path);
        next.push(edge.from);
        const cause = assess(graph, input, edge.from, targetId, depth, path);
        if (cause) found.push(cause);
      }
    }
    frontier = next;
  }

  return found
    // A lesson the placement check passed over never comes before one with answers behind it.
    .sort((a, b) => Number(a.placedPast) - Number(b.placedPast) || b.priority - a.priority || a.depth - b.depth || a.subtopicId.localeCompare(b.subtopicId))
    .slice(0, MAX_ROOT_CAUSES);
}

function assess(
  graph: KnowledgeGraph,
  input: RootCauseInput,
  id: string,
  targetId: string,
  depth: number,
  pathFromTarget: string[],
): RootCause | null {
  const node = graph.nodes.get(id)!;
  // Never send a student back to something their class has not been taught yet.
  if (!taughtByClass(node, input.studentClass)) return null;
  const record = getRecord(input.mastery, id);
  const depthWeight = DEPTH_WEIGHT[depth - 1] ?? 0;
  const via = [...pathFromTarget].reverse();
  const courseOrder = inCourseOrder(graph, targetId);
  const base = { subtopicId: id, targetId, depth, via, score: record.score, evidenceCount: record.evidenceCount, courseOrder };

  if (record.evidenceCount > 0) {
    if (record.score >= WEAK_BELOW) return null;
    const weakness = (WEAK_BELOW - record.score) / WEAK_BELOW;
    const certainty = 0.5 + 0.5 * Math.min(1, record.evidenceCount / FULL_EVIDENCE);
    const strong = record.score < STRONG_BELOW && record.evidenceCount >= STRONG_MIN_EVIDENCE;
    const cause = { ...base, kind: "weak" as const, placedPast: false, priority: round(weakness * certainty * depthWeight), strong };
    return { ...cause, reason: reasonFor(graph, cause) };
  }
  if (input.seen.has(id)) return null;
  const placedPast = input.placedPast?.has(id) ?? false;
  const weight = placedPast ? PLACED_PAST_WEIGHT : UNTESTED_WEIGHT;
  const cause = { ...base, kind: "untested" as const, placedPast, priority: round(weight * depthWeight), strong: false };
  return { ...cause, reason: reasonFor(graph, cause) };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** "Differentiation builds on Algebraic simplification, and your mastery there is 32% after 6 answers." */
export function reasonFor(graph: KnowledgeGraph, cause: Omit<RootCause, "reason">): string {
  const subjectId = graph.nodes.get(cause.targetId)?.subjectId;
  const target = nodeLabel(graph, cause.targetId);
  const name = nodeLabel(graph, cause.subtopicId, subjectId);
  const evidence = cause.placedPast
    ? "your placement check skipped it, so you have not answered anything on it here"
    : cause.kind === "untested"
      ? "you have not tried it yet"
      : `your mastery there is ${cause.score}% after ${cause.evidenceCount} answer${cause.evidenceCount === 1 ? "" : "s"}`;

  if (cause.courseOrder) {
    const gap = cause.depth === 1 ? "just before" : `${cause.depth} units before`;
    return `${name} comes ${gap} ${target} in course order, and ${evidence}.`;
  }
  if (cause.via.length === 0) return `${target} builds on ${name}, and ${evidence}.`;
  const chain = [...cause.via].reverse().map((id) => nodeLabel(graph, id, subjectId));
  const counted = `${cause.evidenceCount} answer${cause.evidenceCount === 1 ? "" : "s"}`;
  const tail = cause.placedPast
    ? `Your placement check skipped ${name}, so you have not answered anything on it here.`
    : cause.kind === "untested"
      ? `You have not tried ${name} yet.`
      : `Your mastery in ${name} is ${cause.score}% after ${counted}.`;
  return `${target} builds on ${[...chain, name].join(", which builds on ")}. ${tail}`;
}

/**
 * The one root cause worth putting on Home unasked: across the student's stuck subtopics, the strongest
 * weak ancestor (low marks on real evidence). Untested ancestors never qualify: that waits for the button.
 */
export function strongestRootCause(graph: KnowledgeGraph, input: RootCauseInput, candidateIds: readonly string[]): RootCause | null {
  let best: RootCause | null = null;
  for (const id of [...candidateIds].sort()) {
    if (!isStuck(getRecord(input.mastery, id))) continue;
    for (const cause of rootCauses(graph, input, id)) {
      if (!cause.strong) continue;
      if (!best || cause.priority > best.priority) best = cause;
    }
  }
  return best;
}

/** How long a suggestion asks for: a lesson re-read and a short practice set. */
export const ROOT_CAUSE_MINUTES = 15;

/** "Before Differentiation, spend 15 minutes on Limits." */
export function suggestionHeadline(cause: Pick<RootCause, "kind"> & { placedPast?: boolean }, targetName: string, causeName: string): string {
  if (cause.placedPast) return `Before ${targetName}, make sure of ${causeName}. Your placement check skipped it.`;
  return cause.kind === "untested"
    ? `Before ${targetName}, try ${causeName}. You have not opened it yet.`
    : `Before ${targetName}, spend ${ROOT_CAUSE_MINUTES} minutes on ${causeName}.`;
}
