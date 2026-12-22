"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "@phosphor-icons/react";
import type { AnswerResult } from "@/features/learning/server/answer-actions";
import { QuestionCard } from "@/features/practice/components/question-card";
import type { ReviewQuestion } from "@/lib/server/mistakes/view";
import { PassagePanel } from "./passage-panel";
import { StuckOffers } from "@/features/knowledge-graph/components/stuck-offers";
import { PatternCheckCard } from "@/features/mistakes/components/patterns/pattern-check-card";

/**
 * One review session over the mistakes due today, in a fixed order (oldest first, passages together).
 * Grading, mastery and the notebook itself are all updated on the server by submitAnswer.
 */
export function MistakeReview({ items }: { items: ReviewQuestion[] }) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<AnswerResult[]>([]);
  const answeredCurrent = results.length > index;

  if (index >= items.length) return <ReviewSummary results={results} subtopicIds={items.slice(0, results.length).map((i) => i.question.subtopicId)} />;

  const current = items[index];
  const last = index + 1 >= items.length;
  const card = (
    <QuestionCard key={current.question.id} question={current.question} surface="notebook" onAnswered={(r) => setResults((prev) => [...prev, r])} />
  );

  return (
    <section className="mk-review" style={{ ["--accent" as string]: current.accent }}>
      <header className="practice-header">
        <div>
          <span className="eyebrow">Mistakes notebook</span>
          <h1>Review due mistakes</h1>
        </div>
        <div className="practice-counter">
          <span>
            Question {index + 1} of {items.length}
          </span>
          <small>
            <span className="mk-review__dot" aria-hidden /> {current.subjectName} · {current.topicName}
          </small>
        </div>
      </header>

      <div className="mk-review__progress" role="progressbar" aria-label="Review progress" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={results.length}>
        <span style={{ width: `${(results.length / items.length) * 100}%` }} />
      </div>

      {current.passage ? (
        <div className="mk-review__split">
          <PassagePanel passage={current.passage} stem={current.question.stem} />
          {card}
        </div>
      ) : (
        card
      )}

      {answeredCurrent && (
        <button type="button" className="primary-action mk-review__next" onClick={() => setIndex((i) => i + 1)}>
          {last ? "Finish review" : "Next mistake"} <ArrowRight size={18} weight="bold" aria-hidden />
        </button>
      )}
    </section>
  );
}

function ReviewSummary({ results, subtopicIds }: { results: AnswerResult[]; subtopicIds: string[] }) {
  const count = (outcome: AnswerResult["notebookOutcome"]) => results.filter((r) => r.notebookOutcome === outcome).length;
  const cleared = count("cleared");
  const progressed = count("progressed");
  const again = count("missed-again");
  const right = results.filter((r) => r.correct).length;

  const headline =
    cleared > 0
      ? `${cleared} ${cleared === 1 ? "mistake" : "mistakes"} cleared for good.`
      : right > 0
        ? "Good work. You are closing the gaps."
        : "Done. These ones need another look.";

  return (
    <section className="mk-review mk-summary">
      <span className="eyebrow">Review complete</span>
      <h1>{headline}</h1>
      <dl className="mk-summary__stats">
        <div className="is-cleared">
          <dt>Cleared</dt>
          <dd className="num">{cleared}</dd>
          <small>Right on two different days</small>
        </div>
        <div className="is-halfway">
          <dt>Halfway there</dt>
          <dd className="num">{progressed}</dd>
          <small>Back in 3 days for the second try</small>
        </div>
        <div className="is-again">
          <dt>Back tomorrow</dt>
          <dd className="num">{again}</dd>
          <small>Read the explanation, then try again</small>
        </div>
      </dl>
      <PatternCheckCard />
      <StuckOffers subtopicIds={subtopicIds} />
      <div className="summary-actions">
        <Link className="primary-action" href="/mistakes">
          Back to the notebook
        </Link>
        <Link className="secondary-action" href="/practice">
          Practise something new
        </Link>
      </div>
    </section>
  );
}
