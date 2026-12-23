"use client";

import Link from "next/link";
import type { Route } from "next";
import { MathText } from "@/components/ui/math-text";
import { MisconceptionNote } from "@/components/ui/misconception-note";
import { ScoreCelebration } from "@/components/ui/score-celebration";
import type { Passage } from "@/lib/content/schema";
import { PassagePanel } from "@/features/mistakes/components/passage-panel";
import type { QuizReviewItem } from "@/features/quiz/server/actions";
import { QuestionHelp } from "@/features/tutor/components/question-help";
import { ConstructionLink } from "@/features/board/components/construction-link";
import { ExperimentLink } from "@/features/labs/components/experiment-link";
import { StuckOffers } from "@/features/knowledge-graph/components/stuck-offers";
import { PatternCheckCard } from "@/features/mistakes/components/patterns/pattern-check-card";

export type QuizAnswers = Record<string, { optionId?: string; value?: string }>;

/** The marked paper: score, then every question with its verdict and explanation. */
export function QuizReview({
  title,
  items,
  answers,
  subjectSlug,
  gamified,
  subtopicIds = [],
  passages = {},
}: {
  title: string;
  items: QuizReviewItem[];
  answers: QuizAnswers;
  subjectSlug: string;
  gamified: boolean;
  /** Subtopics the student answered in this paper: Why am I stuck? is offered for the ones it left low. */
  subtopicIds?: readonly string[];
  /** Question id → the passage it was about, to read again beside the explanation. */
  passages?: Record<string, Passage>;
}) {
  /** Manual-review questions carry no correctness signal, so the score excludes them. */
  const scored = items.filter((i) => !i.pendingReview);
  const correct = scored.filter((i) => i.correct).length;
  const percentage = scored.length > 0 ? Math.round((correct / scored.length) * 100) : 0;

  return (
    <section className="quiz-review">
      <header>
        <span className="eyebrow">Results</span>
        <h1>{title}</h1>
        <p className="quiz-score">
          {correct}/{scored.length} · {percentage}%
        </p>
        {gamified && <ScoreCelebration percent={percentage} />}
      </header>

      <PatternCheckCard />
      <StuckOffers subtopicIds={subtopicIds} />

      <ol className="review-list">
        {items.map((item, i) => (
          <li key={item.questionId} className={item.pendingReview ? "is-pending" : item.correct ? "is-correct" : "is-incorrect"}>
            <p className="review-index">Question {i + 1}</p>
            {passages[item.questionId] && (
              <details className="passage-stack review-passage">
                <summary>Read “{passages[item.questionId]!.title}” again</summary>
                <PassagePanel passage={passages[item.questionId]!} stem={item.stem} />
              </details>
            )}
            <p className="question-stem">
              <MathText text={item.stem} />
            </p>
            <p className="review-verdict">
              {item.pendingReview
                ? "Needs manual review — compare your answer with the explanation below"
                : item.correct
                  ? "Correct"
                  : `Your answer: ${item.yourAnswerLabel || "not answered"} · Correct: ${item.correctAnswerLabel}`}
            </p>
            {item.misconception && <MisconceptionNote note={item.misconception} />}
            <p className="review-explanation">
              <MathText text={item.explanation} />
            </p>
            <ExperimentLink experiment={item.experiment} />
            <ConstructionLink construction={item.construction} />
            <QuestionHelp questionId={item.questionId} surface="quiz-review" answer={answers[item.questionId] ?? {}} />
          </li>
        ))}
      </ol>

      <div className="summary-actions">
        <Link className="primary-action" href={`/practice/${subjectSlug}` as Route}>
          Practise the weak areas
        </Link>
        <Link className="secondary-action" href="/progress">
          See progress
        </Link>
      </div>
    </section>
  );
}
