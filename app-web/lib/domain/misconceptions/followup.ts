import { addDays } from "@/lib/domain/planner/dates";
import { FIRST_FOLLOW_UP_DAYS } from "./check";
import { reasons } from "./explain";
import type { MisconceptionMap, MisconceptionState, StatusChange } from "./types";

/** After the first follow-up is right, the second comes this many days later. */
export const SECOND_FOLLOW_UP_DAYS = 7;
/** Follow-ups right, each on a different day, to resolve it. */
export const RIGHTS_TO_RESOLVE = 2;

/** Whether a confirmed misconception's one-question follow-up is due. */
export function followUpDue(state: MisconceptionState, today: string): boolean {
  return state.status === "confirmed" && state.nextCheckOn !== undefined && state.nextCheckOn <= today && state.lastFollowUpOn !== today;
}

/**
 * Records a follow-up answer. Right twice on separate days: resolved. Wrong: still confirmed, the count starts again
 * and the next one is in three days.
 */
export function answerFollowUp(
  state: MisconceptionState,
  id: string,
  ok: boolean,
  today: string,
): { state: MisconceptionState; change: StatusChange | null } | null {
  if (!followUpDue(state, today)) return null;
  if (!ok) {
    const reason = reasons.followUpWrong();
    return {
      state: { ...state, rightInARow: 0, lastFollowUpOn: today, nextCheckOn: addDays(today, FIRST_FOLLOW_UP_DAYS), reason },
      change: { id, from: "confirmed", to: "confirmed", reason },
    };
  }
  if ((state.rightInARow ?? 0) + 1 >= RIGHTS_TO_RESOLVE) {
    const reason = reasons.resolved();
    return {
      state: { status: "resolved", hits: [], since: today, reason, ...(state.guidedOn ? { guidedOn: state.guidedOn } : {}) },
      change: { id, from: "confirmed", to: "resolved", reason },
    };
  }
  const nextCheckOn = addDays(today, SECOND_FOLLOW_UP_DAYS);
  return { state: { ...state, rightInARow: 1, lastFollowUpOn: today, nextCheckOn, reason: reasons.followUpRight(nextCheckOn) }, change: null };
}

/**
 * The fix-it pathway's questions are done. The first follow-up moves to three days from now, so the student gets time
 * between the practice and the check; a follow-up streak already under way keeps its date.
 */
export function markGuided(state: MisconceptionState, today: string): MisconceptionState | null {
  if (state.status !== "confirmed") return null;
  if (state.guidedOn === today) return state;
  if (state.rightInARow === 1) return { ...state, guidedOn: today };
  const nextCheckOn = addDays(today, FIRST_FOLLOW_UP_DAYS);
  return { ...state, guidedOn: today, nextCheckOn, reason: reasons.guided(nextCheckOn) };
}

/** "Not now" on the end-of-session card: not offered again until tomorrow. */
export function snooze(state: MisconceptionState, today: string): MisconceptionState {
  return state.status === "suspected" ? { ...state, snoozedUntil: addDays(today, 1) } : state;
}

export type AgendaKind = "follow-up" | "finish-check" | "check" | "fix";

export interface AgendaItem {
  id: string;
  kind: AgendaKind;
  /** Why it is on the list, in plain words. */
  reason: string;
  minutes: number;
}

const ORDER: Record<AgendaKind, number> = { "follow-up": 0, "finish-check": 1, check: 2, fix: 3 };

/**
 * What to do about patterns today, most urgent first: a due follow-up (it only counts on its day), a check left
 * half done, a new suspicion, then a confirmed pattern whose fix-it pathway is not done yet. The planner and Home put
 * these above ordinary review. A snoozed suspicion waits until tomorrow.
 */
export function patternAgenda(map: MisconceptionMap | undefined, today: string): AgendaItem[] {
  const items: Array<AgendaItem & { since: string }> = [];
  for (const [id, state] of Object.entries(map ?? {})) {
    if (followUpDue(state, today)) items.push({ id, kind: "follow-up", reason: "One question to see whether the fix has stuck.", minutes: 1, since: state.since });
    else if (state.status === "checking") items.push({ id, kind: "finish-check", reason: "You started a quick check on this. Finish it to know for sure.", minutes: 2, since: state.since });
    else if (state.status === "suspected" && !(state.snoozedUntil && state.snoozedUntil > today))
      items.push({ id, kind: "check", reason: "Three quick questions will tell us whether this is really a pattern.", minutes: 2, since: state.since });
    else if (state.status === "confirmed" && !state.guidedOn)
      items.push({ id, kind: "fix", reason: "A short fix: what goes wrong, the right way, then three questions.", minutes: 8, since: state.since });
  }
  return items
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || b.since.localeCompare(a.since) || a.id.localeCompare(b.id))
    .map((item) => ({ id: item.id, kind: item.kind, reason: item.reason, minutes: item.minutes }));
}
