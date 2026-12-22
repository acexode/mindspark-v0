"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { Gear } from "@/lib/domain/arena/types";
import type { AnswerView } from "@/lib/server/arena/play";
import { RevealLine, TurnQuestion } from "../components/turn-question";
import { answerTurn } from "../server/actions";
import { GearPicker } from "./gear-picker";
import type { LiveTurn } from "./types";
import type { useBattle } from "./use-battle";

interface Props {
  battle: ReturnType<typeof useBattle>;
  turn: LiveTurn;
  reveal: AnswerView | null;
  matchId: string;
  duel: boolean;
  cityName: string;
  /** Set to what should happen when the clock runs out. */
  expire: RefObject<() => void>;
}

/** The question for one player: a tap or A to D answers, then the verdict, the reason and the gear for the next one. */
export function SoloQuestion({ battle, turn, reveal, matchId, duel, cityName, expire }: Props) {
  const { submit, next, finish, pending } = battle;
  const [chosen, setChosen] = useState<string | null>(null);
  const [gear, setGear] = useState<Gear | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);

  const answer = useCallback(
    (optionId: string | null) => {
      setChosen((now) => now ?? optionId);
      void submit(() => answerTurn(matchId, turn.index, optionId));
    },
    [submit, matchId, turn.index],
  );
  useEffect(() => {
    expire.current = () => answer(null);
  }, [answer, expire]);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    if (reveal) nextButton.current?.focus({ preventScroll: true });
  }, [reveal]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (reveal || chosen !== null || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      const at = Math.max("abcd".indexOf(k), "1234".indexOf(k));
      const option = k.length === 1 && at !== -1 ? turn.question.options[at] : undefined;
      if (!option) return;
      e.preventDefault();
      answer(option.id);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reveal, chosen, turn, answer]);

  return (
    <>
      <TurnQuestion ref={heading} question={turn.question} index={turn.index} chosen={chosen} reveal={reveal} pending={pending} onChoose={answer} />
      {reveal ? (
        <div className="bo-after">
          <RevealLine reveal={reveal} opponentName={duel ? "Blackout" : undefined} gear={turn.gearUsed} />
          <button ref={nextButton} type="button" className="btn btn--primary btn--lg" disabled={pending} onClick={() => void (reveal.last ? finish() : next(gear))}>
            {reveal.last ? (duel ? `Who takes ${cityName}?` : "See the city") : "Next question"}
            <ArrowRight size={18} weight="bold" aria-hidden="true" />
          </button>
          {duel && !reveal.last && reveal.state.gear.ready > 0 && <GearPicker ready={reveal.state.gear.ready} chosen={gear} nextWorth={reveal.nextWorth} onChoose={setGear} />}
          {!reveal.correct && (
            <div className="bo-why">
              <b>Why</b>
              <p>
                <MathText text={reveal.explanation} />
              </p>
            </div>
          )}
        </div>
      ) : (
        <p className="bo-hint">Press A to D to answer</p>
      )}
    </>
  );
}
