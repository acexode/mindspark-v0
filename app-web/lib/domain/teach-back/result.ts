import type { Marking, PointResult, PointStatus, SpecPoint, TeachBackRecord, TeachBackState } from "./types";

/** Coverage that earns the Teaching Mastery badge, with no incorrect statements. */
export const BADGE_COVERAGE = 80;
/** Below this many words there is nothing to mark yet; the student is asked to write a little more. */
export const MIN_WORDS = 12;
export const MAX_ANSWER_CHARS = 6000;

const WEIGHT: Record<PointStatus, number> = { covered: 1, partly: 0.5, missing: 0 };

/** A point with a wrong statement tied to it cannot also count as fully explained. */
export function applyErrors(marking: Marking): Marking {
  const flagged = new Set(marking.incorrect.map((i) => i.keyPoint).filter(Boolean));
  const points: PointResult[] = marking.points.map((p) => (p.status === "covered" && flagged.has(p.id) ? { ...p, status: "partly" } : p));
  return { ...marking, points };
}

/** Coverage, 0 to 100, computed here from the per-point results: covered counts 1, partly a half. */
export function coverage(points: readonly Pick<PointResult, "status">[]): number {
  if (points.length === 0) return 0;
  const total = points.reduce((sum, p) => sum + WEIGHT[p.status], 0);
  return Math.round((100 * total) / points.length);
}

export function earnsBadge(marking: Marking): boolean {
  return coverage(marking.points) >= BADGE_COVERAGE && marking.incorrect.length === 0;
}

/**
 * The record after an attempt. Best only rises; the badge date is set the first time it is earned and never moves.
 * `newBadge` is true only on that first time, for the badge moment.
 */
export function recordAttempt(state: TeachBackState | undefined, subtopicId: string, marking: Marking, today: string): { state: TeachBackState; record: TeachBackRecord; newBadge: boolean } {
  const previous = state?.[subtopicId];
  const score = coverage(marking.points);
  const newBadge = !previous?.badgeOn && earnsBadge(marking);
  const record: TeachBackRecord = {
    best: Math.max(previous?.best ?? 0, score),
    lastOn: today,
    ...(previous?.badgeOn ? { badgeOn: previous.badgeOn } : newBadge ? { badgeOn: today } : {}),
  };
  return { state: { ...(state ?? {}), [subtopicId]: record }, record, newBadge };
}

/**
 * The follow-up goes to the biggest gap: a missing point before a partly one, and among those the largest point
 * (the most to explain). Null when everything is covered.
 */
export function pickFollowUp(points: readonly SpecPoint[], results: readonly PointResult[]): SpecPoint | null {
  const rank = (status: PointStatus | undefined) => (status === "missing" ? 0 : status === "partly" ? 1 : 2);
  const gaps = points
    .map((point, order) => ({ point, order, status: results.find((r) => r.id === point.id)?.status }))
    .filter((g) => rank(g.status) < 2)
    .sort((a, b) => rank(a.status) - rank(b.status) || b.point.text.length - a.point.text.length || a.order - b.order);
  return gaps[0]?.point ?? null;
}

/** The question to ask: the point's written follow-up, else the model's, else a plain one built from the point. */
export function followUpQuestion(point: SpecPoint, modelQuestion?: string | null): string {
  if (point.ask) return point.ask;
  if (modelQuestion) return modelQuestion;
  return `One part is still missing from your explanation. In a sentence or two, add this: ${point.text.replace(/\.$/, "")}. How would you put it in your own words?`;
}

/** The answer the follow-up is marked on: the first explanation plus the new part, so coverage can only grow. */
export function combinedAnswer(answer: string, followUpAnswer: string): string {
  return `${answer.trim()}\n\n${followUpAnswer.trim()}`;
}

/** The ids of points still not covered, for the evidence log. */
export function missingIds(points: readonly PointResult[]): string[] {
  return points.filter((p) => p.status !== "covered").map((p) => p.id);
}

/**
 * After the follow-up, each point keeps the better of its two results, so answering a follow-up never costs the
 * student a point they had already explained. Incorrect statements come from the new marking (it read everything).
 */
export function keepBest(previous: Marking, next: Marking): Marking {
  const points = next.points.map((point) => {
    const before = previous.points.find((p) => p.id === point.id);
    return before && WEIGHT[before.status] > WEIGHT[point.status] ? before : point;
  });
  return { mode: next.mode, points, incorrect: next.incorrect };
}
