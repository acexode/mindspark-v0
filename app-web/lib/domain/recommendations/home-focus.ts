import type { AgendaKind } from "@/lib/domain/misconceptions/followup";

/**
 * Home shows one card about something to fix, not two: either the most urgent pattern item or the strongest root
 * cause. The other stays on its own page (the Patterns tab; Why am I stuck? on the topic page and the map) and gets
 * one quiet line under the card that won.
 *
 * Order, with the reason:
 * 1. A due follow-up: it only counts on its day.
 * 2. A check left half done: finishing it is two minutes and settles the question.
 * 3. A new suspicion to check: two minutes, and it decides whether there is anything to fix at all.
 * 4. A root cause (only ever shown when strong: weak on several answers): it blocks what the student is studying now.
 * 5. A confirmed pattern's fix: the longest job, and the planner and the Patterns tab already list it.
 */
export type HomeFocus = "pattern" | "root-cause" | null;

const BEFORE_ROOT_CAUSE: ReadonlySet<AgendaKind> = new Set(["follow-up", "finish-check", "check"]);

export function homeFocus(pattern: AgendaKind | null, rootCause: boolean): HomeFocus {
  if (pattern && BEFORE_ROOT_CAUSE.has(pattern)) return "pattern";
  if (rootCause) return "root-cause";
  return pattern ? "pattern" : null;
}
