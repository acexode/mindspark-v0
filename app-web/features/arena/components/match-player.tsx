"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { answerTurn, finishMatch, openTurn } from "@/features/arena/server/actions";
import type { AnswerView, TurnView } from "@/lib/server/arena/play";
import type { PipState } from "./pips";
import { Scoreboard, type Opponent } from "./scoreboard";
import { LeaveMatch } from "./leave-match";
import { RevealLine, TurnQuestion } from "./turn-question";
import { useTurnClock } from "./use-turn-clock";

type Live = Extract<TurnView, { done: false }>;
export type OpponentSetup = Exclude<Opponent, { kind: "bot" }> | { kind: "bot"; name: string; rating: number };

interface Props {
  matchId: string;
  total: number;
  opponent: OpponentSetup;
  youRating?: number;
  /** What the student has already played (a reload mid-match). */
  history: PipState[];
  botHistory: PipState[];
}

const STATE_OF = (a: AnswerView): PipState => (a.timedOut ? "blank" : a.correct ? "right" : "wrong");

/** A match, one question at a time. Every step is decided on the server; this only shows it. */
export function MatchPlayer({ matchId, total, opponent, youRating, history, botHistory }: Props) {
  const router = useRouter();
  const [turn, setTurn] = useState<Live | null>(null);
  const [reveal, setReveal] = useState<AnswerView | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<PipState[]>(history);
  const [theirs, setTheirs] = useState<PipState[]>(botHistory);
  const [announce, setAnnounce] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const busy = useRef(false);

  const finish = useCallback(async () => {
    setPending(true);
    const result = await finishMatch(matchId);
    if ("error" in result) {
      setError(result.error);
      setPending(false);
      return;
    }
    router.replace(`/arena/match/${matchId}/result`);
  }, [matchId, router]);

  const load = useCallback(async () => {
    setPending(true);
    const view = await openTurn(matchId);
    setPending(false);
    if ("error" in view) return setError(view.error);
    if (view.done) return void finish();
    setTurn(view);
    setReveal(null);
    setChosen(null);
    setAnnounce(`Question ${view.index + 1} of ${view.total}.`);
    requestAnimationFrame(() => headingRef.current?.focus());
  }, [matchId, finish]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = useCallback(
    async (optionId: string | null) => {
      if (!turn || busy.current || reveal) return;
      busy.current = true;
      setNotice(null);
      setChosen(optionId);
      setPending(true);
      const result = await answerTurn(matchId, turn.index, optionId);
      busy.current = false;
      setPending(false);
      if ("error" in result) {
        // Already closed (a slow connection, a second tab): say so, then move on with the server's view.
        setNotice("That question had already closed, so it counts as time run out. Here is the next one.");
        return void load();
      }
      setReveal(result);
      setMine((m) => m.map((s, i) => (i === result.index ? STATE_OF(result) : s)));
      if (result.opponent) setTheirs((m) => m.map((s, i) => (i === result.index ? (result.opponent!.correct ? "right" : "wrong") : s)));
      setAnnounce(`${result.correct ? "Right." : result.timedOut ? "Time ran out." : "Not this one."} Score ${result.you.score}${result.opponentTally ? ` to ${result.opponentTally.score}` : ""}.`);
      requestAnimationFrame(() => nextRef.current?.focus());
    },
    [turn, reveal, matchId, load],
  );

  const clockInput = turn ? { key: `${turn.index}`, graceMs: turn.graceMs, limitMs: turn.limitMs, elapsedMs: turn.elapsedMs } : null;
  const clock = useTurnClock(clockInput, Boolean(turn) && !reveal && !pending, () => void submit(null));

  // A to D (or 1 to 4) answer; Enter moves on once the answer is shown.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!turn || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable='true']")) return;
      const k = e.key.toLowerCase();
      const at = "abcdefgh".indexOf(k) !== -1 ? "abcdefgh".indexOf(k) : "12345678".indexOf(k);
      if (!reveal && at !== -1 && turn.question.options[at] && chosen === null) {
        e.preventDefault();
        void submit(turn.question.options[at]!.id);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [turn, reveal, chosen, submit]);

  const index = turn?.index ?? history.findIndex((s) => s === "waiting");
  const pipsYou = mine.map((s, i) => (s === "waiting" && i === index && !reveal ? "now" : s));
  const botAnswered = Boolean(opponent.kind === "bot" && turn && !reveal && turn.opponentMs !== undefined && clock.t >= turn.graceMs + turn.opponentMs);
  const pipsThem = theirs.map((s, i) => (s === "waiting" && i === index && botAnswered ? "answered" : s));
  const score = (states: PipState[]) => states.filter((s) => s === "right").length;
  const board: Opponent = opponent.kind === "bot" ? { ...opponent, states: pipsThem, score: score(theirs), answered: botAnswered } : opponent;

  return (
    <div className="arena-play">
      <Scoreboard
        you={{ states: pipsYou, score: score(mine), rating: youRating }}
        opponent={board}
        index={Math.max(0, index)}
        total={total}
        idle={reveal ? (reveal.last ? "Last question done" : "Next when you are ready") : "Getting ready"}
        clock={turn && !reveal ? { ...clock, graceMs: turn.graceMs, limitMs: turn.limitMs } : null}
      />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      {error && (
        <div className="arena-error" role="alert">
          <p>{error}</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => router.push("/arena")}>
            Back to the Arena
          </button>
        </div>
      )}

      {notice && !reveal && (
        <p className="arena-notice" role="status">
          {notice}
        </p>
      )}
      {turn && (
        <TurnQuestion ref={headingRef} question={turn.question} index={turn.index} chosen={chosen} reveal={reveal} pending={pending} onChoose={(id) => void submit(id)} />
      )}
      {!turn && !error && <div className="arena-question card arena-question--loading" aria-busy="true" />}

      <div className="arena-after" hidden={!reveal}>
        {reveal && (
          <>
            <RevealLine reveal={reveal} opponentName={opponent.kind === "bot" ? opponent.name : undefined} />
            {!reveal.correct && (
              <details className="arena-why">
                <summary>Why the answer is what it is</summary>
                <p>
                  <MathText text={reveal.explanation} />
                </p>
              </details>
            )}
            <button ref={nextRef} type="button" className="btn btn--primary arena-next" disabled={pending} onClick={() => void (reveal.last ? finish() : load())}>
              {reveal.last ? "See the result" : "Next question"}
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {!turn && pending ? null : (
        <div className="arena-play__foot">
          <span className="arena-play__hint">Press A to D to answer{reveal ? ", Enter for the next question" : ""}.</span>
          <LeaveMatch matchId={matchId} answered={mine.filter((s) => s !== "waiting").length} total={total} />
        </div>
      )}
    </div>
  );
}
