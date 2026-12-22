"use client";

import { useState } from "react";
import { Check, X } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import { plural } from "@/lib/domain/classes/labels";
import type { TestCard } from "@/lib/domain/classes/notice";
import type { ReviewQuestion } from "@/lib/server/classes/sitting";

function verdict(percent: number, wrong: number): string {
  if (wrong === 0) return "Every one right. That's yours now.";
  if (percent >= 70) return `Strong work. ${plural(wrong, "question")} to look at below.`;
  if (percent >= 40) return `A fair start. The ${plural(wrong, "question")} below are where your next marks are.`;
  return "This one was hard going. Take the explanations below a few at a time, and ask your teacher about any that still don't make sense.";
}

/** The student's own marked paper. Says nothing about how anyone else did. */
export function TestReview({ card, review }: { card: TestCard; review: ReviewQuestion[] }) {
  const missed = review.filter((q) => !q.correct);
  const [all, setAll] = useState(missed.length === 0);
  const score = card.score!;
  return (
    <>
      <header className="cls-result">
        <div>
          <p>{card.subject}</p>
          <h1>{card.title}</h1>
          <p>{verdict(score.percent, missed.length)}</p>
        </div>
        <p className="cls-result__mark">
          <b className="num">{score.right}</b>
          <span>of {score.total}</span>
        </p>
      </header>
      <div className="cls-review__bar">
        <h2>{all ? "Every question" : `${plural(missed.length, "question")} to learn from`}</h2>
        {missed.length > 0 && missed.length < review.length && (
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setAll((v) => !v)}>
            {all ? "Only the ones I missed" : "Show every question"}
          </button>
        )}
      </div>
      <ol className="cls-review">
        {(all ? review : missed).map((q) => (
          <li key={q.number}>
            <span className="num" data-right={q.correct || undefined}>
              {q.number}
              {q.correct ? <Check size={14} weight="bold" aria-label="Right" /> : <X size={14} weight="bold" aria-label="Wrong" />}
            </span>
            <div>
              <div className="cls-review__stem">
                <MathText text={q.stem} />
              </div>
              {q.media && <QuestionFigure media={q.media} />}
              <dl>
                {!q.correct && (
                  <div>
                    <dt>You chose</dt>
                    <dd>{q.yours ? <MathText text={q.yours} /> : "Nothing"}</dd>
                  </div>
                )}
                <div data-right>
                  <dt>Answer</dt>
                  <dd>
                    <MathText text={q.right} />
                  </dd>
                </div>
              </dl>
              <p>
                <MathText text={q.explanation} />
              </p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
