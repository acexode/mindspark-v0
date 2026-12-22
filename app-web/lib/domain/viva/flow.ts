import type { PlannedQuestion, VivaEngine, VivaSession, VivaTurn } from "./types";

/**
 * How a session moves: ready (the panel is introduced) → live (one question at a time) → finished (the report).
 * Pure: the server passes in the time and what the model produced, and stores what comes back. The server's clock
 * is the only clock: when a question was asked and answered is never taken from the browser.
 */

/** Longest answer kept. About three typed pages. */
export const MAX_ANSWER_CHARS = 6_000;
/** An answer may arrive this long after its timer ran out (typing the last words, a slow connection) and still count as in time. */
export const TIMER_GRACE_SECONDS = 15;

export function currentTurn(session: Pick<VivaSession, "turns" | "status">): VivaTurn | null {
  if (session.status !== "live") return null;
  const last = session.turns.at(-1);
  return last && last.answer === undefined && !last.passed ? last : null;
}

function asTurn(planned: PlannedQuestion, kind: VivaTurn["kind"], index: number, now: Date): VivaTurn {
  return { ...planned, id: `t${index + 1}`, kind, askedAt: now.toISOString() };
}

/** Calls the panel in: the opening question is asked now, the rest wait in the plan. */
export function startSession(session: VivaSession, opening: PlannedQuestion, plan: readonly PlannedQuestion[], engine: VivaEngine, dropped: number, now: Date): VivaSession {
  return {
    ...session,
    status: "live",
    engine,
    plan: [...plan],
    turns: [asTurn(opening, "main", 0, now)],
    dropped: session.dropped + dropped,
    updatedAt: now.toISOString(),
  };
}

export type AnswerInput = { kind: "answer"; text: string } | { kind: "pass" };

/** Records the answer (or a pass) to the current question. Null when that question is not the current one. */
export function recordAnswer(session: VivaSession, turnId: string, input: AnswerInput, now: Date): VivaSession | null {
  const turn = currentTurn(session);
  if (!turn || turn.id !== turnId) return null;
  const at = now.toISOString();
  const answeredTurn: VivaTurn =
    input.kind === "pass" ? { ...turn, passed: true, answeredAt: at } : { ...turn, answer: input.text.trim().slice(0, MAX_ANSWER_CHARS), answeredAt: at };
  return { ...session, turns: [...session.turns.slice(0, -1), answeredTurn], updatedAt: at };
}

/** Asks the follow-up if there is one, otherwise the next planned question; with none left the session is finished. */
export function advance(session: VivaSession, followUp: PlannedQuestion | null, now: Date): VivaSession {
  const at = now.toISOString();
  if (followUp) return { ...session, turns: [...session.turns, asTurn(followUp, "follow-up", session.turns.length, now)], updatedAt: at };
  const [next, ...rest] = session.plan;
  if (!next) return { ...session, status: "finished", plan: [], updatedAt: at };
  return { ...session, plan: rest, turns: [...session.turns, asTurn(next, "main", session.turns.length, now)], updatedAt: at };
}

/** Ends the session early: unasked questions are dropped and the current one counts as passed. */
export function endEarly(session: VivaSession, now: Date): VivaSession {
  const at = now.toISOString();
  const turns = session.turns.filter((t) => t.answer !== undefined || t.passed);
  return { ...session, status: "finished", plan: [], turns, updatedAt: at };
}

export interface Progress {
  /** Main questions asked so far, and in all. */
  mainAsked: number;
  mainTotal: number;
  followUps: number;
}

export function progressOf(session: Pick<VivaSession, "turns" | "plan">): Progress {
  const mainAsked = session.turns.filter((t) => t.kind === "main").length;
  return { mainAsked, mainTotal: mainAsked + session.plan.length, followUps: session.turns.length - mainAsked };
}

/** Whether an answer came within the timer (plus grace). Always true with no timer. */
export function withinTime(turn: Pick<VivaTurn, "askedAt" | "answeredAt">, timerSeconds: number | null): boolean {
  if (!timerSeconds || !turn.answeredAt) return true;
  return Date.parse(turn.answeredAt) - Date.parse(turn.askedAt) <= (timerSeconds + TIMER_GRACE_SECONDS) * 1000;
}
