"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, CheckCircle, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { WorldUi } from "../worlds/ui";
import type { Room } from "./use-room";

const LETTERS = "ABCD";

/**
 * A long question or explanation grows up over the scene. This tells the scene's own layer how far (`--lv-over`), so
 * the messages and the cheers ride on the panel's edge instead of being covered by it.
 */
function followEdge(dock: HTMLElement | null) {
  const stage = dock?.parentElement?.querySelector<HTMLElement>(".lv-stage");
  if (!dock || !stage) return;
  const measure = () => {
    const [d, s] = [dock.getBoundingClientRect(), stage.getBoundingClientRect()];
    const beside = d.left >= s.right - 1;
    stage.style.setProperty("--lv-over", `${beside ? 0 : Math.max(0, Math.round(s.bottom - d.top))}px`);
  };
  const watch = new ResizeObserver(measure);
  watch.observe(dock);
  watch.observe(stage);
  return () => {
    watch.disconnect();
    stage.style.removeProperty("--lv-over");
  };
}

/** The question, the player's choice and what came of the last answer. The same in every world; its place is the world's. */
export function Question({ room, world }: { room: Room; world: WorldUi }) {
  const { view, now, act } = room;
  const { card, round } = view;
  const [picked, setPicked] = useState<{ n: number; optionId: string } | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const drawing = useRef(-1);

  const sprint = !round;
  const between = sprint ? view.opensAt !== undefined : round.phase === "reveal";
  // The key is only known once the question is closed; before that "reveal" just says what was locked in.
  const shown = between ? view.reveal : undefined;
  const chosen = view.reveal?.optionId ?? (picked && card && picked.n === card.n ? picked.optionId : undefined);
  const locked = between || chosen !== undefined;
  const waitMs = view.opensAt !== undefined ? Math.max(0, view.opensAt - now) : 0;

  const answer = useCallback(
    async (optionId: string) => {
      if (!card) return;
      setPicked({ n: card.n, optionId });
      if (!(await act({ do: "answer", n: card.n, optionId }))) setPicked(null);
    },
    [act, card],
  );
  const next = useCallback(() => void act({ do: "next" }), [act]);
  const choose = useCallback((value: string) => void act({ do: "choose", value }), [act]);

  // After a right answer the next question comes by itself; after a wrong one the student says when.
  const auto = sprint && between && Boolean(shown?.correct) && waitMs <= 0;
  useEffect(() => {
    if (!auto || !card || drawing.current === card.n) return;
    drawing.current = card.n;
    next();
  }, [auto, card, next]);

  const canNext = sprint ? between && !shown?.correct && waitMs <= 0 : between;
  useEffect(() => {
    if (canNext) nextButton.current?.focus({ preventScroll: true });
  }, [canNext]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
      const k = e.key.toLowerCase();
      const at = Math.max("abcd".indexOf(k), "1234".indexOf(k));
      const option = card?.question.options[at];
      if (at !== -1 && option && !locked) {
        e.preventDefault();
        return void answer(option.id);
      }
      const value = world.keys?.(k, view);
      if (value) choose(value);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [answer, card, choose, locked, view, world]);

  if (!card) return <section className="lv-dock" aria-busy="true" />;
  const { Choice } = world;
  const people = view.players.filter((p) => !p.away);
  const ready = view.players.find((p) => p.id === view.me);

  return (
    <section className="lv-dock" aria-label="Question" ref={followEdge}>
      {round && <RoundClock room={room} />}
      {Choice && <Choice view={view} choose={choose} open={between} />}
      <article className="lv-question" key={card.n} data-between={between || undefined}>
        <h2>
          <MathText text={card.question.stem} />
        </h2>
        {card.question.media && <QuestionFigure media={card.question.media} />}
        <div className="lv-options" role="group" aria-label="Options">
          {card.question.options.map((o, i) => {
            const right = shown && o.id === shown.correctOptionId;
            const wrong = shown && !shown.correct && o.id === shown.optionId;
            return (
              <button key={o.id} type="button" disabled={locked} aria-pressed={chosen === o.id} data-state={right ? "right" : wrong ? "wrong" : shown ? "dim" : chosen === o.id ? "chosen" : undefined} onClick={() => void answer(o.id)}>
                <span aria-hidden="true">{LETTERS[i]}</span>
                <span>
                  <span className="sr-only">Option {LETTERS[i]}: </span>
                  <MathText text={o.text} />
                </span>
                {right && <CheckCircle size={22} weight="fill" aria-label="The right answer" />}
                {wrong && <XCircle size={22} weight="fill" aria-label="Your answer" />}
              </button>
            );
          })}
        </div>
      </article>

      {round && round.phase === "question" && chosen !== undefined && (
        <p className="lv-in" role="status">
          Locked in. {people.filter((p) => p.in).length} of {people.length} have answered.
        </p>
      )}
      {shown && !(sprint && shown.correct) && (
        <div className="lv-after">
          <p role="status">
            <b data-tone={shown.correct ? "right" : "wrong"}>{shown.correct ? "Right." : shown.optionId ? "Not this one." : "Time ran out on that one."}</b> <MathText text={shown.explanation} />
          </p>
          {sprint ? (
            <button ref={nextButton} type="button" className="lv-btn" disabled={waitMs > 0} onClick={next}>
              {waitMs > 0 ? `Back in ${Math.ceil(waitMs / 1000)}` : "Carry on"}
              <ArrowRight size={18} weight="bold" aria-hidden="true" />
            </button>
          ) : (
            <button ref={nextButton} type="button" className="lv-btn" onClick={() => void act({ do: "ready" })}>
              {ready && round && view.players.length > 0 ? `Ready · ${Math.max(0, Math.ceil((round.until - now) / 1000))} s` : "Ready"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Rounds: the shared clock, and how many are in. */
function RoundClock({ room }: { room: Room }) {
  const { view, now } = room;
  const round = view.round!;
  const card = view.card!;
  const answering = round.phase === "question";
  const reading = answering && now < round.from + card.graceMs;
  const left = Math.max(0, round.until - now);
  const share = reading ? 1 : answering ? left / card.limitMs : left / Math.max(1, round.until - round.from);
  return (
    <div className="lv-clock" data-low={(answering && !reading && left < 5_000) || undefined} data-phase={round.phase}>
      <span className="num">
        Round {round.index + 1} <small>of {round.total}</small>
      </span>
      <i aria-hidden="true">
        <b style={{ transform: `scaleX(${Math.max(0, Math.min(1, share))})` }} />
      </i>
      <span className="num">{reading ? "Read" : `${Math.ceil(left / 1000)} s`}</span>
    </div>
  );
}
