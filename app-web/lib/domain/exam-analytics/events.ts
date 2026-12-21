import { EVENT_CAP, type MockEvent } from "./types";

/**
 * Events implied by an autosave: what changed between the saved answers and flags and the new ones.
 * `t` is the server's time of the save. An answer that disappears is not an event (the exam screen has no
 * "clear answer"; a missing answer means a stale autosave, not a decision).
 */
export function progressEvents(
  before: { answers: Record<string, string>; flagged: readonly string[] },
  after: { answers: Record<string, string>; flagged: readonly string[] },
  t: string,
): MockEvent[] {
  const out: MockEvent[] = [];
  for (const [q, opt] of Object.entries(after.answers)) {
    const was = before.answers[q];
    if (was === opt) continue;
    out.push({ t, q, e: was ? "change" : "answer", opt });
  }
  const wasFlagged = new Set(before.flagged);
  const isFlagged = new Set(after.flagged);
  for (const q of isFlagged) if (!wasFlagged.has(q)) out.push({ t, q, e: "flag" });
  for (const q of wasFlagged) if (!isFlagged.has(q)) out.push({ t, q, e: "unflag" });
  return out;
}

/** A "question shown" ping. A repeat of the question already on screen adds nothing. */
export function viewEvent(trail: readonly MockEvent[], q: string, t: string): MockEvent | null {
  for (let i = trail.length - 1; i >= 0; i--) {
    if (trail[i].e === "view") return trail[i].q === q ? null : { t, q, e: "view" };
  }
  return { t, q, e: "view" };
}

/** Appends up to the cap. Past it, new events are dropped and the analysis says the trail is incomplete. */
export function appendEvents(trail: readonly MockEvent[] | undefined, add: readonly MockEvent[], cap = EVENT_CAP): MockEvent[] {
  const base = trail ?? [];
  const room = Math.max(0, cap - base.length);
  return room === 0 ? [...base] : [...base, ...add.slice(0, room)];
}
