"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Sparkle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { HelpMode, HelpTurn } from "@/lib/domain/homework/types";
import type { ExampleCard } from "@/lib/server/homework/view";

const MODE_LABEL: Record<HelpMode, string> = { hint: "Hint", guide: "Guide", teach: "Teach" };

/** A similar example the tutor taught from: a worked example's steps with their reasons, or a bank question's explanation. */
function Example({ card }: { card: ExampleCard }) {
  if (card.kind === "worked") {
    return (
      <figure className="hw-example">
        <figcaption className="hw-example__head">
          <span className="hw-example__kicker">Similar example</span>
          <strong>{card.title}</strong>
        </figcaption>
        <p className="hw-example__problem">
          <MathText text={card.problem} />
        </p>
        <ol className="hw-example__steps">
          {card.steps.map((step, i) => (
            <li key={i}>
              <span className="hw-example__math">
                <MathText text={`$${step.math}$`} />
              </span>
              <span className="hw-example__why">{step.why}</span>
            </li>
          ))}
        </ol>
        {card.href && (
          <Link href={card.href as Route} className="hw-example__link">
            Walk through it yourself, predicting each step <ArrowRight size={14} aria-hidden />
          </Link>
        )}
      </figure>
    );
  }
  return (
    <figure className="hw-example">
      <figcaption className="hw-example__head">
        <span className="hw-example__kicker">Similar question, worked</span>
      </figcaption>
      <p className="hw-example__problem">
        <MathText text={card.stem} />
      </p>
      <p className="hw-example__answer">
        <span>Answer:</span> <MathText text={card.answerLabel} />
      </p>
      <p className="hw-example__why">
        <MathText text={card.explanation} />
      </p>
    </figure>
  );
}

const ASK_LABEL: Record<HelpMode, string> = { hint: "Hint me", guide: "Guide me", teach: "Teach me" };

export function HelpThread({ turns, examples, asking }: { turns: readonly HelpTurn[]; examples: Record<string, ExampleCard>; asking: { mode: HelpMode; text?: string } | null }) {
  if (turns.length === 0 && !asking) {
    return (
      <div className="hw-empty">
        <p className="hw-empty__title">Where would you like to start?</p>
        <p>Try a hint first. If you&apos;re still stuck, Guide me takes you through it one step at a time, and you do each step yourself.</p>
      </div>
    );
  }
  return (
    <ol className="hw-thread" aria-label="Help so far" aria-live="polite">
      {turns.map((turn, i) =>
        turn.role === "student" ? (
          <li key={i} className="hw-msg is-student">
            <span className="hw-msg__bubble">{turn.text}</span>
          </li>
        ) : (
          <li key={i} className="hw-msg is-tutor">
            <span className="hw-msg__avatar" aria-hidden>
              <Sparkle size={16} weight="fill" />
            </span>
            <div className="hw-msg__body">
              <span className="hw-msg__label">
                {MODE_LABEL[turn.mode]}
                <span className={`hw-msg__source${turn.source === "ai" ? " is-ai" : ""}`}>{turn.source === "ai" ? "AI tutor" : "From the lesson"}</span>
              </span>
              <div className="hw-msg__text">
                {turn.text.split(/\n{2,}/).map((paragraph, j) => (
                  <p key={j}>
                    <MathText text={paragraph} />
                  </p>
                ))}
              </div>
              {turn.example && examples[turn.example.id] && <Example card={examples[turn.example.id]!} />}
            </div>
          </li>
        ),
      )}
      {asking && (
        <li className="hw-msg is-student">
          <span className="hw-msg__bubble">{asking.text || ASK_LABEL[asking.mode]}</span>
        </li>
      )}
      {asking && (
        <li className="hw-msg is-tutor is-thinking">
          <span className="hw-msg__avatar" aria-hidden>
            <Sparkle size={16} weight="fill" />
          </span>
          <div className="hw-msg__body">
            <span className="hw-msg__label">{MODE_LABEL[asking.mode]}</span>
            <span className="hw-thinking">
              <span className="typing-dots" aria-hidden>
                <i />
                <i />
                <i />
              </span>
              Thinking it through…
            </span>
          </div>
        </li>
      )}
    </ol>
  );
}
