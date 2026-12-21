import { addDays } from "@/lib/domain/planner/dates";
import { reasons } from "./explain";
import type { MisconceptionState, StatusChange } from "./types";

/** The check asks this many questions... */
export const PROBE_COUNT = 3;
/** ...and needs at least this many to mean anything. */
export const MIN_PROBES = 2;
/** Wrong in the pattern's way on at least this many probes: confirmed. */
export const CONFIRM_AT = 2;
/** The first follow-up comes this many days after confirmation (or after the fix-it pathway). */
export const FIRST_FOLLOW_UP_DAYS = 3;

/** What the probe choice needs to know about the misconception and the bank. */
export interface ProbeInput {
  /** The misconception's own subtopics: probes never come from elsewhere. */
  subtopicIds: readonly string[];
  /** `remedy.probeQuestionIds`, in the catalogue's order: preferred. */
  preferred: readonly string[];
  /** Bank questions with an option that maps to this misconception, with their subtopic, in a stable order. */
  pool: ReadonlyArray<{ id: string; subtopicId: string }>;
  /** Questions the student has answered before, anywhere. */
  answered: ReadonlySet<string>;
  /** Never asked: the questions that raised the suspicion, and any already used. */
  exclude: ReadonlySet<string>;
}

/**
 * Chooses probe questions: from the misconception's subtopics only, never a question that raised the suspicion,
 * unanswered before answered, and the catalogue's own probes before other mapped questions. Deterministic.
 */
export function chooseProbes(input: ProbeInput, count = PROBE_COUNT): string[] {
  const subtopics = new Set(input.subtopicIds);
  const preferredRank = new Map(input.preferred.map((id, i) => [id, i]));
  const ordered = input.pool
    .map((q, index) => ({ ...q, index }))
    .filter((q) => subtopics.has(q.subtopicId) && !input.exclude.has(q.id))
    .sort((a, b) => {
      const seen = Number(input.answered.has(a.id)) - Number(input.answered.has(b.id));
      if (seen !== 0) return seen;
      const ra = preferredRank.get(a.id) ?? Infinity;
      const rb = preferredRank.get(b.id) ?? Infinity;
      return ra !== rb ? ra - rb : a.index - b.index;
    });
  return [...new Set(ordered.map((q) => q.id))].slice(0, count);
}

/** The questions that raised the suspicion: never asked again in the check. */
export function triggerQuestions(state: MisconceptionState): Set<string> {
  return new Set(state.hits.filter((h) => !h.weak).map((h) => h.q));
}

/** Starts (or keeps) the check. A check already under way keeps its questions, so a reload asks the same ones. */
export function startCheck(state: MisconceptionState, questionIds: readonly string[], today: string): { state: MisconceptionState; change: StatusChange | null } | null {
  if (state.status === "checking" && state.check) return { state, change: null };
  if (state.status !== "suspected" || questionIds.length < MIN_PROBES) return null;
  const rest: MisconceptionState = { ...state };
  delete rest.snoozedUntil;
  return {
    state: { ...rest, status: "checking", since: today, reason: reasons.checking(questionIds.length), check: { questionIds: [...questionIds], answers: [], startedOn: today } },
    change: null,
  };
}

export type CheckVerdict = "confirmed" | "dismissed";

/** How many probes went wrong the pattern's way, out of how many. */
export function checkScore(state: MisconceptionState): { pattern: number; answered: number; total: number } {
  const check = state.check;
  if (!check) return { pattern: 0, answered: 0, total: 0 };
  return { pattern: check.answers.filter((a) => a.pattern).length, answered: check.answers.length, total: check.questionIds.length };
}

/**
 * Records one probe answer. `pattern` is true when the answer was wrong with an option that maps to this
 * misconception (a wrong answer for another reason is not this pattern). After the last probe the check is scored:
 * `CONFIRM_AT` or more pattern answers confirm it, anything less dismisses it.
 */
export function answerProbe(
  state: MisconceptionState,
  id: string,
  questionId: string,
  ok: boolean,
  pattern: boolean,
  today: string,
): { state: MisconceptionState; change: StatusChange | null; verdict: CheckVerdict | null } | null {
  const check = state.check;
  if (state.status !== "checking" || !check || !check.questionIds.includes(questionId)) return null;
  if (check.answers.some((a) => a.q === questionId)) return { state, change: null, verdict: null };

  const answers = [...check.answers, { q: questionId, ok, pattern: pattern && !ok }];
  const next: MisconceptionState = { ...state, check: { ...check, answers } };
  if (answers.length < check.questionIds.length) return { state: next, change: null, verdict: null };

  const hits = answers.filter((a) => a.pattern).length;
  const total = check.questionIds.length;
  const threshold = Math.min(CONFIRM_AT, total);
  if (hits >= threshold) {
    const reason = reasons.confirmed(hits, total);
    return {
      state: { status: "confirmed", hits: state.hits, since: today, reason, check: next.check, nextCheckOn: addDays(today, FIRST_FOLLOW_UP_DAYS), rightInARow: 0 },
      change: { id, from: "checking", to: "confirmed", reason },
      verdict: "confirmed",
    };
  }
  const reason = reasons.dismissed(hits, total);
  return {
    // The old hits are spent: it takes new ones to raise it again.
    state: { status: "dismissed", hits: [], since: today, reason, check: next.check },
    change: { id, from: "checking", to: "dismissed", reason },
    verdict: "dismissed",
  };
}
