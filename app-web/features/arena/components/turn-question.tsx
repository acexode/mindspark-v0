"use client";

import { forwardRef } from "react";
import { CheckCircle, Clock, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import { formatSeconds } from "@/lib/domain/arena/timing";
import type { Gear } from "@/lib/domain/arena/types";
import type { AnswerView, PublicTurn } from "@/lib/server/arena/play";

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

interface Props {
  question: PublicTurn;
  index: number;
  chosen: string | null;
  reveal: AnswerView | null;
  pending: boolean;
  onChoose: (optionId: string) => void;
}

function optionState(id: string, chosen: string | null, reveal: AnswerView | null): string | undefined {
  if (!reveal) return id === chosen ? "chosen" : undefined;
  if (id === reveal.correctOptionId) return "right";
  if (id === reveal.optionId) return "wrong";
  return "dim";
}

/** The question and its four options. One tap (or A to D on a keyboard) answers. */
export const TurnQuestion = forwardRef<HTMLHeadingElement, Props>(function TurnQuestion({ question, index, chosen, reveal, pending, onChoose }, headingRef) {
  const locked = Boolean(reveal) || pending || chosen !== null;
  return (
    <article className="arena-question card">
      <h2 className="arena-question__stem" ref={headingRef} tabIndex={-1}>
        <span className="sr-only">Question {index + 1}. </span>
        <MathText text={question.stem} />
      </h2>
      {question.media && <QuestionFigure media={question.media} />}
      <div className="arena-options" role="group" aria-label="Options">
        {question.options.map((o, i) => (
          <button
            key={o.id}
            type="button"
            className="arena-option"
            data-state={optionState(o.id, chosen, reveal)}
            aria-pressed={chosen === o.id}
            disabled={locked}
            onClick={() => onChoose(o.id)}
          >
            <span className="arena-option__key" aria-hidden="true">
              {LETTERS[i]}
            </span>
            <span className="arena-option__text">
              <span className="sr-only">Option {LETTERS[i]}: </span>
              <MathText text={o.text} />
            </span>
            {reveal && o.id === reveal.correctOptionId && <CheckCircle className="arena-option__mark" size={22} weight="fill" aria-label="The right answer" />}
            {reveal && o.id === reveal.optionId && !reveal.correct && <XCircle className="arena-option__mark" size={22} weight="fill" aria-label="Your answer" />}
          </button>
        ))}
      </div>
    </article>
  );
});

/** One line on how the question went, for the student and (in a battle) for Blackout. */
export function RevealLine({ reveal, opponentName, gear }: { reveal: AnswerView; opponentName?: string; gear?: Gear }) {
  const light = `${reveal.won.you} ${reveal.won.you === 1 ? "block" : "blocks"} lit`;
  const you = reveal.timedOut ? "Time ran out. Nothing lost." : reveal.correct ? `Right${reveal.ms === 0 ? "" : ` in ${formatSeconds(reveal.ms)}`}: ${light}.` : "Not this one.";
  const them = !reveal.opponent || !opponentName
    ? null
    : !reveal.opponent.correct
      ? `${opponentName} got it wrong.`
      : gear === "inverter"
        ? `${opponentName} was right too, but your Inverter kept the lights on.`
        : `${opponentName} was right${reveal.correct ? " too" : ""}: ${reveal.won.them} cut.`;
  return (
    <div className="arena-reveal" data-tone={reveal.correct ? "right" : reveal.timedOut ? "time" : "wrong"}>
      <span className="arena-reveal__icon" aria-hidden="true">
        {reveal.correct ? <CheckCircle size={22} weight="fill" /> : reveal.timedOut ? <Clock size={22} weight="fill" /> : <XCircle size={22} weight="fill" />}
      </span>
      <p>
        <b>{you}</b> {them}
      </p>
    </div>
  );
}
