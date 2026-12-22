import "server-only";
import { getQuestionById } from "@/lib/content/loader";
import { misconceptionNote, type MisconceptionNote } from "@/lib/content/misconception-note";
import type { InlineMedia } from "@/lib/content/schema";
import { gradeAnswer } from "@/lib/domain/assessment/grading";
import { answerTurn, botTally, closeExpired, closeRemaining, currentIndex, leaveCounts, openTurn, playerTally, type Tally } from "@/lib/domain/arena/match";
import { allowedGear, charges, lightTally, turnLight } from "@/lib/domain/arena/light";
import { finishMatch } from "@/lib/domain/arena/records";
import { answerVersus, type VersusPicks } from "@/lib/domain/arena/versus";
import { readArena, type ArenaMatch, type Gear, type MatchResult } from "@/lib/domain/arena/types";
import type { EvidenceEvent } from "@/lib/domain/evidence/types";
import { localDate } from "@/lib/domain/student/activity";
import { logEvidence } from "@/lib/server/evidence/store";
import { applyCourseEvidence } from "@/lib/server/exams/record";
import { recordMisconceptions } from "@/lib/server/misconceptions/record";
import { updateProfile } from "@/lib/server/profile/store";
import { updateMatchWith } from "./store";

/**
 * Playing a match, one server call per step. The browser is told the question (no key), how long it may read and
 * answer, and (in a duel) when the opponent will answer this one; whether the opponent was right, and which option
 * was, it learns only after it has answered. Every time is the server's.
 */

export interface PublicTurn {
  id: string;
  stem: string;
  media?: InlineMedia;
  /** In the order to show them. */
  options: Array<{ id: string; text: string }>;
}

/** Where the battle stands: light won by each side, and the gear in hand. */
export interface BattleState {
  light: { you: number; them: number };
  gear: { ready: number; run: number };
}

export type TurnView =
  | {
      done: false;
      index: number;
      total: number;
      question: PublicTurn;
      graceMs: number;
      limitMs: number;
      /** Time since the question was first shown, so a reload resumes the same clock. */
      elapsedMs: number;
      /** Duel: when the opponent answers this question, counted from the end of the grace. */
      opponentMs?: number;
      /** Blocks of light this question is worth, and any gear in use on it. */
      worth: number;
      gearUsed?: Gear;
      state: BattleState;
      you: Tally;
      opponent?: Tally;
    }
  | { done: true };

export interface AnswerView {
  index: number;
  last: boolean;
  correct: boolean;
  timedOut: boolean;
  ms: number;
  optionId?: string;
  correctOptionId: string;
  explanation: string;
  misconception?: MisconceptionNote;
  opponent?: { correct: boolean; ms: number };
  you: Tally;
  opponentTally?: Tally;
  /** Light won on this question, and the battle after it. */
  won: { you: number; them: number };
  state: BattleState;
  /** What the next question is worth, so a storm round can be seen coming. */
  nextWorth?: number;
  versus?: { a?: string; b?: string; aRight: boolean; bRight: boolean; first?: "a" | "b" };
}

export type ArenaError = { error: string };

export function battleState(match: ArenaMatch): BattleState {
  return { light: lightTally(match), gear: match.mode === "duel" ? charges(match.turns) : { ready: 0, run: 0 } };
}

function publicTurn(match: ArenaMatch, index: number): PublicTurn | null {
  const turn = match.turns[index]!;
  const q = getQuestionById(turn.questionId);
  if (!q?.options) return null;
  const text = new Map(q.options.map((o) => [o.id, o.text]));
  return { id: q.id, stem: q.stem, media: q.media, options: turn.order.map((id) => ({ id, text: text.get(id) ?? "" })) };
}

export async function openArenaTurn(profileId: string, matchId: string, now = Date.now(), wanted?: Gear): Promise<TurnView | ArenaError> {
  return updateMatchWith<TurnView | ArenaError>(profileId, matchId, (stored) => {
    if (!stored) return { result: { error: "That match has ended." } };
    if (stored.submittedAt) return { result: { done: true } };
    const { match, index } = openTurn(stored, now, stored.mode === "duel" ? allowedGear(stored.turns, wanted) : undefined);
    if (index === -1) return { result: { done: true }, write: match };
    const question = publicTurn(match, index);
    if (!question) return { result: { error: "This question is no longer in the bank." } };
    const turn = match.turns[index]!;
    return {
      write: match,
      result: {
        done: false,
        index,
        total: match.turns.length,
        question,
        graceMs: turn.graceMs,
        limitMs: turn.limitMs,
        elapsedMs: Math.max(0, now - Date.parse(turn.shownAt!)),
        opponentMs: match.bot?.turns[index]?.ms,
        worth: turn.worth ?? 1,
        gearUsed: turn.gear,
        state: battleState(match),
        you: playerTally(match),
        opponent: match.bot ? botTally(match, index) : undefined,
      },
    };
  });
}

/**
 * Closes the current question with the student's answer (`null`: the time ran out). An answered question counts as
 * ordinary practice exactly once: mastery, XP, coverage, the notebook and one `arena` evidence event. A question left
 * to time out records nothing: the student may not have read it.
 */
export async function answerArenaTurn(profileId: string, matchId: string, index: number, optionId: string | null, now = Date.now()): Promise<AnswerView | ArenaError> {
  const events: EvidenceEvent[] = [];
  const view = await updateMatchWith<AnswerView | ArenaError>(profileId, matchId, async (stored) => {
    if (!stored || stored.submittedAt || stored.mode === "versus") return { result: { error: "That match has ended." } };
    const question = getQuestionById(stored.turns[index]?.questionId ?? "");
    if (!question?.correctOptionId) return { result: { error: "This question is no longer in the bank." } };
    const out = answerTurn(stored, index, optionId, (id) => gradeAnswer(question, { optionId: id }).correct, now);
    if (!out.ok) return { result: { error: out.reason === "not-current" ? "That question has already been answered." : "That answer could not be taken." } };

    let turn = out.turn;
    if (turn.optionId && !turn.recorded) {
      const today = localDate(new Date(now));
      await updateProfile((p) => applyCourseEvidence(p, question, Boolean(turn.correct), today, { src: "arena", opt: turn.optionId, into: events }));
      turn = { ...turn, recorded: true };
    }
    const match = { ...out.match, turns: out.match.turns.map((t, i) => (i === index ? turn : t)) };
    const bot = match.bot?.turns[index];
    return {
      write: match,
      result: {
        index,
        last: currentIndex(match) === -1,
        correct: Boolean(turn.correct),
        timedOut: Boolean(turn.timedOut),
        ms: turn.ms ?? turn.limitMs,
        optionId: turn.optionId,
        correctOptionId: question.correctOptionId,
        explanation: question.explanation,
        misconception: misconceptionNote(question, turn.optionId, Boolean(turn.correct)) ?? undefined,
        opponent: bot ? { correct: bot.correct, ms: bot.ms } : undefined,
        you: playerTally(match),
        opponentTally: match.bot ? botTally(match, index + 1) : undefined,
        won: turnLight(turn, bot?.correct),
        state: battleState(match),
        nextWorth: match.turns[index + 1]?.worth,
      },
    };
  });
  if (events.length > 0) {
    await logEvidence(profileId, events);
    await recordMisconceptions(profileId, events);
  }
  return view;
}

/** Closes a question for two players on one laptop. Nothing is recorded: the app cannot know who is at the keys. */
export async function answerVersusTurn(profileId: string, matchId: string, index: number, picks: VersusPicks, now = Date.now()): Promise<AnswerView | ArenaError> {
  return updateMatchWith<AnswerView | ArenaError>(profileId, matchId, (stored) => {
    const question = stored ? getQuestionById(stored.turns[index]?.questionId ?? "") : null;
    if (!stored || !question?.correctOptionId) return { result: { error: "That match has ended." } };
    const out = answerVersus(stored, index, picks, (id) => gradeAnswer(question, { optionId: id }).correct, now);
    if (!out.ok) return { result: { error: "That question has already been answered." } };
    return {
      write: out.match,
      result: {
        index,
        last: currentIndex(out.match) === -1,
        correct: Boolean(out.turn.correct),
        timedOut: Boolean(out.turn.timedOut),
        ms: 0,
        optionId: out.turn.optionId,
        correctOptionId: question.correctOptionId,
        explanation: question.explanation,
        you: playerTally(out.match),
        won: turnLight(out.turn),
        state: battleState(out.match),
        nextWorth: out.match.turns[index + 1]?.worth,
        versus: out.turn.versus,
      },
    };
  });
}

/**
 * Ends a match: when every question is closed, or when the student leaves (`left`). Ratings, bests and the weekly
 * card change once, in the same profile write; a second call returns the stored result.
 */
export async function finishArena(profileId: string, matchId: string, left = false, now = Date.now()): Promise<MatchResult | ArenaError> {
  return updateMatchWith<MatchResult | ArenaError>(profileId, matchId, async (stored) => {
    if (!stored) return { result: { error: "That match has ended." } };
    if (stored.submittedAt && stored.result) return { result: stored.result };
    let match = closeExpired(stored, now);
    const open = currentIndex(match) !== -1;
    if (open && !left) return { result: { error: "There are still questions to answer." } };
    const abandoned = open && !leaveCounts(match);
    if (open && !abandoned) match = closeRemaining(match, now);
    const at = new Date(now).toISOString();
    let finished = match;
    await updateProfile((p) => {
      const f = finishMatch(match, readArena(p.arena), at, abandoned);
      finished = f.match;
      return { ...p, arena: f.arena };
    });
    return { result: finished.result!, write: finished };
  });
}
