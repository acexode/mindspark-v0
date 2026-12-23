"use client";

import { forwardRef } from "react";
import { CheckCircle, ArrowBendDownRight } from "@phosphor-icons/react";
import { MathBlock, MathText } from "@/components/ui/math-text";
import { MisconceptionNote } from "@/components/ui/misconception-note";
import { wordsLine } from "@/lib/domain/worked-examples/words-line";
import type { PredictOutcome } from "@/lib/domain/worked-examples/walkthrough";

interface StepItemProps {
  number: number;
  total: number;
  math: string;
  why: string;
  /** Present when this step was predicted first: the verdict sits above the step. */
  outcome?: PredictOutcome;
  latest: boolean;
}

/** One revealed step: the line, then the reason for it. Focusable, so a new step can take focus as it appears. */
export const StepItem = forwardRef<HTMLLIElement, StepItemProps>(function StepItem({ number, total, math, why, outcome, latest }, ref) {
  const words = wordsLine(math);
  return (
    <li ref={ref} tabIndex={-1} className={`we-step ${latest ? "is-latest" : ""} ${outcome ? "is-predicted" : ""}`} aria-label={`Step ${number} of ${total}`}>
      <span className="we-step__num" aria-hidden>
        {number}
      </span>
      <div className="we-step__body">
        {outcome && <Verdict outcome={outcome} />}
        {words ? <p className="we-step__words">{words}</p> : <MathBlock latex={math} />}
        <p className="we-step__why">
          <MathText text={why} />
        </p>
      </div>
    </li>
  );
});

function Verdict({ outcome }: { outcome: PredictOutcome }) {
  if (outcome.correct) {
    return (
      <p className="we-verdict is-right">
        <CheckCircle size={18} weight="fill" aria-hidden />
        <span>
          <strong>You called it.</strong> Option {outcome.picked.toUpperCase()} is the next line.
        </span>
      </p>
    );
  }
  return (
    <div className="we-verdict-group">
      <p className="we-verdict is-wrong">
        <ArrowBendDownRight size={18} weight="bold" aria-hidden />
        <span>
          <strong>Not this time.</strong> You picked {outcome.picked.toUpperCase()}; the next line is option {outcome.correctOptionId.toUpperCase()}, shown below with
          the reason for it.
        </span>
      </p>
      {outcome.misconception && <MisconceptionNote note={outcome.misconception} />}
    </div>
  );
}
