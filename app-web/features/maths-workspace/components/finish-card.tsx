"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, Check, CheckCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { MisconceptionNote } from "@/components/ui/misconception-note";
import { describeMasteryChange } from "@/lib/domain/mastery/describe";
import type { Span } from "@/lib/domain/maths-workspace/spans";
import { NumberLine } from "./number-line";
import type { AnswerResult } from "@/features/learning/server/answer-actions";

/**
 * Shown once the last line is an answer that fits the question. A bank question is then submitted like any practice
 * answer (and only then counts); a problem from elsewhere just says well done.
 */
interface FinishCardProps {
  graded: boolean;
  answer: string;
  /** What an inequality's answer allows, drawn on a number line. */
  solution?: Span[];
  pending: boolean;
  result: AnswerResult | null;
  error: string | null;
  nextHref: string | null;
  backHref: string;
  backLabel: string;
  onSubmit(): void;
}

export function FinishCard({ graded, answer, solution, pending, result, error, nextHref, backHref, backLabel, onSubmit }: FinishCardProps) {
  return (
    <section className="mw-finish" aria-labelledby="mw-finish-title" tabIndex={-1}>
      <div className="mw-finish__seal" aria-hidden>
        <Check size={28} weight="bold" aria-hidden />
      </div>
      <div className="mw-finish__main">
        <p className="mw-finish__kicker">Every line follows</p>
        <h2 id="mw-finish-title" className="mw-finish__title">
          Solved: <MathText text={`$${answer}$`} />
        </h2>
        {solution && <NumberLine spans={solution} />}
        {!result && (
          <p className="mw-finish__body">
            {graded
              ? "Submit it as your answer to this question. It counts like an answer in practice."
              : "That's the answer. Nothing is marked here, so try another or go back."}
          </p>
        )}
        {result && (
          <div className="mw-finish__result" role="status">
            <p className="mw-finish__verdict">
              <CheckCircle size={18} weight="fill" aria-hidden /> {result.correct ? "Marked correct" : "Marked, but not as correct"}
            </p>
            {result.misconception && <MisconceptionNote note={result.misconception} />}
            <p className="mw-finish__explanation">
              <MathText text={result.explanation} />
            </p>
            <p className="mw-finish__mastery">
              {describeMasteryChange(result.masteryDelta, result.masteryScore)}
              {result.xpAwarded > 0 && ` · +${result.xpAwarded} XP`}
            </p>
          </div>
        )}
        {error && (
          <p className="mw-finish__error" role="alert">
            {error}
          </p>
        )}
        <div className="mw-finish__actions">
          {graded && !result && (
            <button type="button" className="btn btn--primary" onClick={onSubmit} disabled={pending}>
              {pending ? "Submitting…" : "Submit my answer"}
            </button>
          )}
          {(result || !graded) && nextHref && (
            <Link className="btn btn--primary" href={nextHref as Route}>
              Next problem <ArrowRight size={18} aria-hidden />
            </Link>
          )}
          <Link className="btn btn--ghost" href={backHref as Route}>
            {backLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}
