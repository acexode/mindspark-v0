"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ArrowRight, Check, X } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { AnswerView } from "@/lib/server/arena/play";
import { answerVersus } from "../server/actions";
import type { LiveTurn } from "./types";
import type { useBattle } from "./use-battle";

type Player = "a" | "b";
const KEYS: Record<Player, string> = { a: "asdf", b: "hjkl" };
const LETTERS = "ABCD";

interface Props {
  battle: ReturnType<typeof useBattle>;
  turn: LiveTurn;
  reveal: AnswerView | null;
  /** Nobody can lock in until the reading time is over, so the race starts level. */
  reading: boolean;
  matchId: string;
  expire: RefObject<() => void>;
}

/** The same question for two players, each with four keys (or a pad to tap). What a player locked stays hidden until both have. */
export function VersusQuestion({ battle, turn, reveal, reading, matchId, expire }: Props) {
  const { submit, next, finish, pending } = battle;
  const [picks, setPicks] = useState<Record<Player, string | null>>({ a: null, b: null });
  const first = useRef<Player | undefined>(undefined);
  const nextButton = useRef<HTMLButtonElement>(null);
  const options = turn.question.options;

  const send = useCallback((p: Record<Player, string | null>) => void submit(() => answerVersus(matchId, turn.index, { ...p, first: first.current })), [submit, matchId, turn.index]);

  const lock = useCallback(
    (player: Player, at: number) => {
      const option = options[at];
      if (!option || reading || reveal || picks[player]) return;
      first.current ??= player;
      const now = { ...picks, [player]: option.id };
      setPicks(now);
      if (now.a && now.b) send(now);
    },
    [options, reading, reveal, picks, send],
  );

  useEffect(() => {
    expire.current = () => send(picks);
  }, [expire, send, picks]);
  useEffect(() => {
    if (reveal) nextButton.current?.focus({ preventScroll: true });
  }, [reveal]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      const k = e.key.toLowerCase();
      for (const player of ["a", "b"] as const) {
        const at = KEYS[player].indexOf(k);
        if (at !== -1) lock(player, at);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lock]);

  const pad = (player: Player) => {
    const name = player === "a" ? "Player 1" : "Player 2";
    const right = player === "a" ? reveal?.versus?.aRight : reveal?.versus?.bRight;
    return (
      <div className="bo-pad" data-player={player}>
        <b>{reveal ? (right ? "Right" : picks[player] ? "Not this one" : "No answer") : picks[player] ? "Locked in" : reading ? "Read first" : "Go!"}</b>
        <div role="group" aria-label={`${name}'s answers`}>
          {options.map((o, i) => (
            <button key={o.id} type="button" disabled={reading || Boolean(reveal) || Boolean(picks[player]) || pending} data-picked={(reveal && picks[player] === o.id) || undefined} aria-label={`${name}: option ${LETTERS[i]}`} onClick={() => lock(player, i)}>
              {LETTERS[i]}
              <kbd>{KEYS[player][i]!.toUpperCase()}</kbd>
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="bo-versus">
      {pad("a")}
      <article className="bo-versus__question">
        <h2>
          <MathText text={turn.question.stem} />
        </h2>
        {turn.question.media && <QuestionFigure media={turn.question.media} />}
        <ol>
          {options.map((o, i) => (
            <li key={o.id} data-state={!reveal ? undefined : o.id === reveal.correctOptionId ? "right" : "dim"}>
              <span aria-hidden="true">{LETTERS[i]}</span>
              <MathText text={o.text} />
              {reveal && o.id === reveal.correctOptionId && <Check size={18} weight="bold" aria-label="The right answer" />}
            </li>
          ))}
        </ol>
        {reveal && (
          <div className="bo-versus__after">
            <p>
              {reveal.versus?.aRight && reveal.versus.bRight ? (
                `Both right. Player ${reveal.versus.first === "a" ? 1 : 2} was quicker and takes an extra block.`
              ) : reveal.versus?.aRight || reveal.versus?.bRight ? (
                `Only player ${reveal.versus.aRight ? 1 : 2} had it.`
              ) : (
                <>
                  <X size={16} weight="bold" aria-hidden="true" /> Neither of you this time. <MathText text={reveal.explanation} />
                </>
              )}
            </p>
            <button ref={nextButton} type="button" className="btn btn--primary" disabled={pending} onClick={() => void (reveal.last ? finish() : next())}>
              {reveal.last ? "Who lights the city?" : "Next question"}
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </button>
          </div>
        )}
      </article>
      {pad("b")}
    </div>
  );
}
