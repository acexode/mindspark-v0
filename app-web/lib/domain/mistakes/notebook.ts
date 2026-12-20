import { addDays } from "@/lib/domain/utme/evidence";

/**
 * One question the student got wrong. Only the id is kept: the question, its answer key and its
 * subject are looked up from content when needed, so nothing here can leak or drift.
 */
export interface MistakeItem {
  questionId: string;
  /** yyyy-mm-dd it first went into the notebook. */
  addedOn: string;
  /** yyyy-mm-dd it comes back. */
  dueOn: string;
  /** Right answers in a row, each on a different day. Two clears it. */
  rightInARow: 0 | 1;
  /** yyyy-mm-dd of the last right answer, so a second right answer the same day does not count. */
  lastRightOn?: string;
  /** Times answered wrong, including the first. 0 for a question that is here because a guess came off. */
  misses: number;
}

export interface MistakeNotebook {
  items: MistakeItem[];
  /** Mistakes put right for good, kept for encouragement. */
  cleared: number;
}

export const EMPTY_NOTEBOOK: MistakeNotebook = { items: [], cleared: 0 };

/**
 * The same spacing as UTME's review queue (lib/domain/utme/evidence.ts: 1, then 3 days), stopped one
 * step earlier: UTME clears after three right answers, the notebook after two on separate days.
 */
export const GAP_AFTER_MISS = 1;
export const GAP_AFTER_RIGHT = 3;
export const RIGHTS_TO_CLEAR = 2;

export type MistakeOutcome = "added" | "missed-again" | "progressed" | "cleared" | "guessed" | "unchanged";

/**
 * Applies one graded answer. A wrong answer goes in (or starts over) and comes back tomorrow.
 * A right answer to a notebook question counts once per day; the second on a later day clears it.
 * A right answer to a question that was never missed changes nothing.
 *
 * A right answer the student said was a guess (`confidence` 1) proves nothing: it never counts toward clearing,
 * and the question comes back in a few days to check, whether or not it was in the notebook before.
 */
export function recordInNotebook(
  notebook: MistakeNotebook | undefined,
  questionId: string,
  correct: boolean,
  today: string,
  confidence?: 1 | 2 | 3,
): { notebook: MistakeNotebook; outcome: MistakeOutcome } {
  const current = notebook ?? EMPTY_NOTEBOOK;
  const existing = current.items.find((item) => item.questionId === questionId);
  const rest = current.items.filter((item) => item.questionId !== questionId);

  if (!correct) {
    const item: MistakeItem = {
      questionId,
      addedOn: existing?.addedOn ?? today,
      dueOn: addDays(today, GAP_AFTER_MISS),
      rightInARow: 0,
      misses: (existing?.misses ?? 0) + 1,
    };
    return { notebook: { ...current, items: [...rest, item] }, outcome: existing ? "missed-again" : "added" };
  }

  if (confidence === 1) {
    const item: MistakeItem = existing
      ? { ...existing, dueOn: addDays(today, GAP_AFTER_RIGHT) }
      : { questionId, addedOn: today, dueOn: addDays(today, GAP_AFTER_RIGHT), rightInARow: 0, misses: 0 };
    return { notebook: { ...current, items: [...rest, item] }, outcome: "guessed" };
  }

  if (!existing || existing.lastRightOn === today) return { notebook: current, outcome: "unchanged" };

  if (existing.rightInARow + 1 >= RIGHTS_TO_CLEAR) {
    return { notebook: { items: rest, cleared: current.cleared + 1 }, outcome: "cleared" };
  }
  const item: MistakeItem = { ...existing, rightInARow: 1, lastRightOn: today, dueOn: addDays(today, GAP_AFTER_RIGHT) };
  return { notebook: { ...current, items: [...rest, item] }, outcome: "progressed" };
}

/** Due today or overdue, oldest due first, then the ones missed most. */
export function dueMistakes(notebook: MistakeNotebook | undefined, today: string): MistakeItem[] {
  return (notebook?.items ?? [])
    .filter((item) => item.dueOn <= today)
    .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || b.misses - a.misses || a.addedOn.localeCompare(b.addedOn) || a.questionId.localeCompare(b.questionId));
}

/** The next day something comes back, for an encouraging "nothing due" state. */
export function nextDueDate(notebook: MistakeNotebook | undefined, today: string): string | null {
  const later = (notebook?.items ?? []).filter((item) => item.dueOn > today).map((item) => item.dueOn).sort();
  return later[0] ?? null;
}

/**
 * What the student sees after answering a notebook question: always a plain-words reason. "guessed" has none here:
 * the confidence line ("Right, but you were guessing...") already says it.
 */
export function describeOutcome(outcome: MistakeOutcome): string | null {
  switch (outcome) {
    case "cleared":
      return "Right twice on different days. Cleared from your mistakes notebook.";
    case "progressed":
      return "Right once. Get it right again in 3 days to clear it.";
    case "missed-again":
      return "Still tricky, so it comes back tomorrow. The explanation above is worth a second read.";
    case "added":
      return "Saved to your mistakes notebook. It comes back tomorrow.";
    default:
      return null;
  }
}
