import { addDays } from "@/lib/domain/planner/dates";
import { reasons } from "./explain";
import type { MisconceptionHit, MisconceptionMap, MisconceptionState, StatusChange } from "./types";

/** A pattern needs this many different questions... */
export const SUSPECT_MIN_QUESTIONS = 2;
/** ...within this many days. */
export const SUSPECT_WINDOW_DAYS = 14;
/** Or one hit the student rated "Very sure" (confidence 3): a confident wrong belief, not a slip. */
export const VERY_SURE = 3;
/** After a false alarm, it takes this many new hits to suspect it again, so a student is not nagged. */
export const REAWAKEN_AFTER_DISMISSED = 3;
/** Hits kept per misconception: enough for every rule above. */
export const HITS_KEPT = 5;

/**
 * How many hits count. Different questions only (the same question twice is one hit). A worked-example prediction is
 * weaker evidence than a bank question (the student is guessing the next line of someone else's working, with the
 * answer about to be shown), so predictions add at most one, and only alongside at least one bank question: two
 * predictions alone never make a pattern.
 */
export function countHits(hits: readonly MisconceptionHit[], today: string, windowDays?: number): { questions: number; predictions: number; total: number } {
  const from = windowDays === undefined ? "" : addDays(today, -windowDays);
  const recent = hits.filter((h) => h.on >= from);
  const questions = new Set(recent.filter((h) => !h.weak).map((h) => h.q)).size;
  const predictions = new Set(recent.filter((h) => h.weak).map((h) => h.q)).size;
  return { questions, predictions, total: questions > 0 ? questions + Math.min(1, predictions) : 0 };
}

const suspected = (state: MisconceptionState, hits: MisconceptionHit[], today: string, reason: string): MisconceptionState => ({
  status: "suspected",
  hits,
  since: today,
  reason,
});

/**
 * Applies one hit: the student chose an option (or predicted a step) that maps to misconception `id`. Returns the new
 * state and the status change, if there was one. Pure: the caller stores the state and logs the change.
 */
export function recordHit(
  current: MisconceptionState | undefined,
  id: string,
  hit: MisconceptionHit,
  today: string,
): { state: MisconceptionState; change: StatusChange | null } {
  const state: MisconceptionState = current ?? { status: "noticed", hits: [], since: today, reason: reasons.noticed() };
  const hits = [...state.hits, hit].slice(-HITS_KEPT);
  const from = current?.status ?? null;
  // Only a move to a status the student can see is a change; a first slip (`noticed`) is not.
  const change = (next: MisconceptionState): { state: MisconceptionState; change: StatusChange | null } => ({
    state: next,
    change: next.status !== from && next.status !== "noticed" ? { id, from, to: next.status, reason: next.reason } : null,
  });

  switch (state.status) {
    case "noticed":
    case "resolved": {
      const again = state.status === "resolved";
      if (hit.conf === VERY_SURE && !hit.weak) return change(suspected(state, hits, today, again ? reasons.suspectedAgainAfterResolved() : reasons.suspectedVerySure()));
      const counted = countHits(hits, today, SUSPECT_WINDOW_DAYS);
      if (counted.total >= SUSPECT_MIN_QUESTIONS) {
        const reason = again
          ? reasons.suspectedAgainAfterResolved()
          : counted.questions >= SUSPECT_MIN_QUESTIONS
            ? reasons.suspectedByQuestions(counted.questions, SUSPECT_WINDOW_DAYS)
            : reasons.suspectedWithPrediction(SUSPECT_WINDOW_DAYS);
        return change(suspected(state, hits, today, reason));
      }
      return change({ ...state, hits });
    }
    case "dismissed": {
      const counted = countHits(hits, today);
      if (counted.total >= REAWAKEN_AFTER_DISMISSED) return change(suspected(state, hits, today, reasons.suspectedAgainAfterDismissed(counted.total)));
      return change({ ...state, hits });
    }
    case "confirmed": {
      // A real slip in practice while follow-ups are under way starts their count again; the status stays.
      if (!hit.weak && state.rightInARow === 1) return change({ ...state, hits, rightInARow: 0, reason: reasons.hitWhileConfirmed() });
      return change({ ...state, hits });
    }
    default:
      // Suspected or being checked: the check decides, so a hit is only remembered.
      return change({ ...state, hits });
  }
}

/** Applies several hits in order, collecting the status changes. */
export function recordHits(
  map: MisconceptionMap | undefined,
  hits: ReadonlyArray<{ id: string; hit: MisconceptionHit }>,
  today: string,
): { map: MisconceptionMap; changes: StatusChange[] } {
  const next: MisconceptionMap = { ...(map ?? {}) };
  const changes: StatusChange[] = [];
  for (const { id, hit } of hits) {
    const result = recordHit(next[id], id, hit, today);
    next[id] = result.state;
    if (result.change) changes.push(result.change);
  }
  return { map: next, changes };
}

/** Where a hit can come from: the answer key's option maps, looked up on the server and injected here. */
export interface HitLookup {
  forAnswer(questionId: string, optionId: string): string | null;
  forPrediction(exampleId: string, step: number, optionId: string): string | null;
}

/** The evidence a hit is read from: a graded answer, or a checked worked-example prediction. */
export type HitSource =
  | { k: "answer"; q: string; ok: boolean; opt?: string; conf?: 1 | 2 | 3 }
  | { k: "worked-example"; ex: string; act: string; ok?: boolean; opt?: string; step?: number }
  | { k: string };

/** The hits in a batch of evidence events: wrong answers and wrong predictions whose option maps to a misconception. */
export function hitsFromEvidence(events: readonly HitSource[], lookup: HitLookup, today: string): Array<{ id: string; hit: MisconceptionHit }> {
  const found: Array<{ id: string; hit: MisconceptionHit }> = [];
  for (const event of events) {
    if (event.k === "answer" && "q" in event) {
      if (event.ok || !event.opt) continue;
      const id = lookup.forAnswer(event.q, event.opt);
      if (id) found.push({ id, hit: { q: event.q, on: today, ...(event.conf ? { conf: event.conf } : {}) } });
    } else if (event.k === "worked-example" && "ex" in event) {
      if (event.act !== "predict" || event.ok !== false || !event.opt || event.step === undefined) continue;
      const id = lookup.forPrediction(event.ex, event.step, event.opt);
      if (id) found.push({ id, hit: { q: event.ex, on: today, weak: true } });
    }
  }
  return found;
}
