"use client";

import { useEffect, useState, useTransition } from "react";
import type { Passage, PublicQuestion } from "@/lib/content/schema";
import { SpokenMaths } from "@/components/ui/spoken-maths";
import { groupByPassage } from "@/lib/domain/assessment/passages";
import { mixOptions } from "@/lib/domain/assessment/option-order";
import { shuffle } from "@/lib/domain/assessment/shuffle";
import { ConfidenceChips } from "@/components/ui/confidence-chips";
import { useAsksConfidence } from "@/features/learning/components/confidence-context";
import type { Confidence } from "@/lib/domain/confidence/confidence";
import { submitQuiz, type QuizReviewItem } from "@/features/quiz/server/actions";
import { QuestionTools } from "@/features/calculator/components/question-tools";
import { QuestionFigure } from "@/components/ui/question-figure";
import { WithPassage } from "@/features/practice/components/with-passage";
import { failureLine, isRouterSignal } from "@/lib/utils/connection-error";
import { QuizReview, type QuizAnswers } from "./quiz-review";

interface QuizSessionProps {
  title: string;
  subjectName: string;
  subjectSlug: string;
  questions: PublicQuestion[];
  durationSeconds: number;
  /** Shown next to the timer, e.g. "Easy" — the pace the student chose before starting. */
  difficultyLabel?: string;
  /** Score celebrations. Off for undergraduates. */
  gamified?: boolean;
  /** Passage id → passage, for questions about one. */
  passages?: Record<string, Passage>;
}


export function QuizSession({
  title,
  subjectName,
  subjectSlug,
  questions,
  durationSeconds,
  difficultyLabel,
  gamified = true,
  passages,
}: QuizSessionProps) {
  // Shuffled after mount: a different random order on the server and the client would break hydration.
  const [shuffled, setShuffled] = useState<typeof questions | null>(null);
  // Shuffled once per paper: a page re-render after a server action must not swap a paper in progress. The page keys
  // this component by subject, mode and topic, so a different quiz starts fresh.
  useEffect(() => {
    setShuffled(
      (prev) =>
        prev ??
        groupByPassage(shuffle(questions)).map((question) => ({
          ...question,
          options: question.options?.length ? mixOptions(question.options) : question.options,
        })),
    );
  }, [questions]);
  const paper = shuffled ?? [];
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [ratings, setRatings] = useState<Record<string, Confidence>>({});
  const [remaining, setRemaining] = useState(durationSeconds);
  const [review, setReview] = useState<QuizReviewItem[] | null>(null);
  const [pending, startTransition] = useTransition();
  /** Handing in did not go through: what to say. The paper stays as it is, to be handed in again. */
  const [failed, setFailed] = useState<string | null>(null);

  const question = paper[index];
  const answeredCount = Object.keys(answers).length;
  const asks = useAsksConfidence(question?.id, "quiz");
  const isLast = index >= paper.length - 1;

  useEffect(() => {
    if (review) return;
    const timer = setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(timer);
  }, [review]);

  useEffect(() => {
    if (remaining === 0 && !review && !pending) handleSubmit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  /** One tap rates the answer and moves on, as Next would; on the last question it only rates. */
  function rate(level: Confidence) {
    setRatings((prev) => ({ ...prev, [question.id]: level }));
    if (!isLast) setIndex(index + 1);
  }

  function record(answer: { optionId?: string; value?: string }) {
    setAnswers((prev) => ({ ...prev, [question.id]: answer }));
  }

  function handleSubmit() {
    startTransition(async () => {
      setFailed(null);
      const result = await submitQuiz(
        paper.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? {}, confidence: answers[q.id] ? ratings[q.id] : undefined })),
      ).catch((error: unknown) => {
        if (isRouterSignal(error)) throw error;
        return { failure: error };
      });
      if ("items" in result) setReview(result.items);
      else setFailed(failureLine("failure" in result ? result.failure : null, "Your answers are still here."));
    });
  }

  if (!shuffled) {
    return (
      <section className="quiz-session" aria-busy="true">
        <p className="sr-only">Preparing your quiz…</p>
      </section>
    );
  }

  if (review) {
    const read = Object.fromEntries(paper.flatMap((q) => (q.passageId && passages?.[q.passageId] ? [[q.id, passages[q.passageId]!]] : [])));
    const touched = paper.filter((q) => answers[q.id]).map((q) => q.subtopicId);
    return <QuizReview title={title} items={review} answers={answers} subjectSlug={subjectSlug} gamified={gamified} subtopicIds={touched} passages={read} />;
  }

  return (
    <section className="quiz-session">
      <header className="quiz-header">
        <div>
          <span className="eyebrow">{subjectName}</span>
          <h1>{title}</h1>
        </div>
        <div className="quiz-timer-block">
          {difficultyLabel && <span className="quiz-difficulty-tag">{difficultyLabel}</span>}
          <div className="quiz-timer" role="timer" aria-live="off">
            {formatTime(remaining)}
          </div>
        </div>
      </header>

      <p className="quiz-progress-text">
        Question {index + 1} of {paper.length} · {answeredCount} answered
      </p>

      <WithPassage question={question} passages={passages}>
        <div className="quiz-question" data-conf-scope>
          <p className="question-stem">
            <SpokenMaths text={question.stem} />
          </p>

          {question.media && <QuestionFigure media={question.media} />}

          {question.options?.length ? (
            <div className="option-list" role="radiogroup" aria-label="Answer options">
              {question.options.map((option, optionIndex) => (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={answers[question.id]?.optionId === option.id}
                  className={`option ${answers[question.id]?.optionId === option.id ? "is-selected" : ""}`}
                  onClick={() => record({ optionId: option.id })}
                >
                  <span className="option-key">{String.fromCharCode(65 + optionIndex)}</span>
                  <SpokenMaths text={option.text} />
                </button>
              ))}
            </div>
          ) : (
            <label className="numeric-answer">
              <span className="sr-only">Your answer</span>
              <input
                type="text"
                inputMode="decimal"
                value={answers[question.id]?.value ?? ""}
                onChange={(e) => record({ value: e.target.value })}
                placeholder="Type your answer"
              />
            </label>
          )}

          <QuestionTools question={question} link={{ kind: "question", ref: question.id }} />

          {asks && (
            <ConfidenceChips
              key={question.id}
              waiting={!answers[question.id]}
              chosen={ratings[question.id] ?? null}
              actionLabel={isLast ? "keep your answer" : "go to the next question"}
              onChoose={rate}
            />
          )}
        </div>
      </WithPassage>

      {failed && (
        <div className="qc-failed" role="alert">
          <p>{failed}</p>
          <button type="button" className="btn btn--secondary btn--sm" onClick={handleSubmit} disabled={pending}>
            Try again
          </button>
        </div>
      )}

      <nav className="quiz-nav">
        <button type="button" className="secondary-action" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          Previous
        </button>
        {!isLast ? (
          <button type="button" className="primary-action" onClick={() => setIndex(index + 1)}>
            Next
          </button>
        ) : (
          <button type="button" className="primary-action" onClick={handleSubmit} disabled={pending}>
            {pending ? "Submitting…" : "Submit quiz"}
          </button>
        )}
      </nav>

      <ol className="quiz-palette" aria-label="Question navigator">
        {paper.map((q, i) => (
          <li key={q.id}>
            <button
              type="button"
              className={`palette-dot ${answers[q.id] ? "is-answered" : ""} ${i === index ? "is-current" : ""}`}
              onClick={() => setIndex(i)}
              aria-label={`Question ${i + 1}${answers[q.id] ? ", answered" : ""}`}
            >
              {i + 1}
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
