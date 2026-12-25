"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { CheckCircle, XCircle } from "@phosphor-icons/react";
import type { PublicQuestion } from "@/lib/content/schema";
import { MathText } from "@/components/ui/math-text";
import { SpokenMaths } from "@/components/ui/spoken-maths";
import { QuestionFigure } from "@/components/ui/question-figure";
import { mixOptions } from "@/lib/domain/assessment/option-order";
import type { AnswerContext, AnswerResult, AnswerSurface } from "@/features/learning/server/answer-actions";
import { ConfidenceChips, ConfidenceMeter } from "@/components/ui/confidence-chips";
import { useAsksConfidence } from "@/features/learning/components/confidence-context";
import { CONFIDENCE_LEVELS, type Confidence } from "@/lib/domain/confidence/confidence";
import { describeMasteryChange } from "@/lib/domain/mastery/describe";
import { MisconceptionNote } from "@/components/ui/misconception-note";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { calculatorHelps } from "@/lib/domain/calculator/calculator-helps";
import { failureLine, isRouterSignal } from "@/lib/utils/connection-error";

export type CardAnswer = { optionId?: string; value?: string };

/** What the card needs to show a marked answer. Mastery, XP and the notebook are only known where the server marked it. */
export type CardResult = Pick<AnswerResult, "correct" | "pendingReview" | "explanation" | "correctAnswerLabel"> & Partial<AnswerResult>;

export interface QuestionCardViewProps<R extends CardResult> {
  question: PublicQuestion;
  /** Marks the answer. If it throws (no connection), the answer stays on the card and can be sent again. */
  submit: (questionId: string, answer: CardAnswer, context: AnswerContext) => Promise<R | { error: string }>;
  onAnswered?: (result: R) => void;
  compact?: boolean;
  /** Quiz mode withholds feedback until the whole paper is submitted. */
  deferFeedback?: boolean;
  onSelectionChange?: (answer: CardAnswer) => void;
  /** Where the card is shown, recorded with the answer in the evidence log. Defaults to practice. */
  surface?: Exclude<AnswerSurface, "workspace">;
  /** Beside the calculator, on the left, until the question is answered. */
  aidBefore?: ReactNode;
  /** Beside the calculator, on the right. */
  aidAfter?: ReactNode;
  /** Ways on from a marked answer. */
  links?: (result: R) => ReactNode;
  /** The foot of the feedback. */
  help?: (answer: CardAnswer) => ReactNode;
}

/**
 * The question card itself, with nothing on it that needs the server: `QuestionCard` adds the tutor, the sketch and
 * the step-by-step link, and the offline app uses it as it is. Keep heavy imports out of this file: it is on every
 * student's phone.
 */
export function QuestionCardView<R extends CardResult>({
  question,
  submit,
  onAnswered,
  compact = false,
  deferFeedback = false,
  onSelectionChange,
  surface = "practice",
  aidBefore,
  aidAfter,
  links,
  help,
}: QuestionCardViewProps<R>) {
  const [selected, setSelected] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [result, setResult] = useState<R | null>(null);
  const [failed, setFailed] = useState<{ line: string; level?: Confidence } | null>(null);
  const [pending, startTransition] = useTransition();
  const [confidence, setConfidence] = useState<Confidence | null>(null);
  // A quiz collects ratings itself (QuizSession), so a deferred card never asks.
  const asks = useAsksConfidence(question.id, surface === "homework" ? "practice" : surface) && !deferFeedback;
  // Shuffled after mount, not during render: a random order on the server and another on the client breaks hydration.
  const [options, setOptions] = useState(() => question.options ?? []);
  // When the question appeared, so the time spent on it can be recorded with the answer.
  const shownAt = useRef<number | null>(null);
  useEffect(() => {
    shownAt.current = Date.now();
    if (question.options?.length) setOptions(mixOptions(question.options));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id]);

  const calculator = !deferFeedback && calculatorHelps(question);

  const hasOptions = options.length > 0;
  const answered = result !== null;

  function select(optionId: string) {
    if (answered) return;
    setSelected(optionId);
    setFailed(null);
    onSelectionChange?.({ optionId });
  }

  function changeValue(next: string) {
    if (answered) return;
    setValue(next);
    setFailed(null);
    onSelectionChange?.({ value: next });
  }

  const hasAnswer = hasOptions ? selected !== null : value.trim().length > 0;

  function check(level?: Confidence) {
    if (deferFeedback || pending) return;
    const answer = hasOptions ? { optionId: selected ?? undefined } : { value };
    if (!answer.optionId && !answer.value) return;
    if (level) setConfidence(level);

    startTransition(async () => {
      const ms = shownAt.current === null ? undefined : Date.now() - shownAt.current;
      // Nothing the student did may be lost to a dropped connection: whatever goes wrong, the answer stays on the card.
      const response = await submit(question.id, answer, { surface, ms, confidence: level }).catch((error: unknown) => {
        if (isRouterSignal(error)) throw error;
        return { error, thrown: true as const };
      });
      if ("error" in response) {
        setFailed({ line: failureLine("thrown" in response ? response.error : null, "Your answer is still here."), level });
        return;
      }
      setFailed(null);
      setResult(response);
      onAnswered?.(response);
    });
  }

  return (
    <div
      data-conf-scope
      data-question-id={question.id}
      className={`question-card ${compact ? "is-compact" : ""} ${
        answered ? (result.pendingReview ? "is-pending" : result.correct ? "is-correct" : "is-incorrect") : ""
      }`}
    >
      <p className="question-stem">
        <SpokenMaths text={question.stem} />
      </p>

      {question.media && <QuestionFigure media={question.media} />}

      {hasOptions ? (
        <div className="option-list" role="radiogroup" aria-label="Answer options">
          {options.map((option, index) => (
            <button
              key={option.id}
              data-option-id={option.id}
              type="button"
              role="radio"
              aria-checked={selected === option.id}
              disabled={answered || pending}
              className={optionClass(selected === option.id, result)}
              onClick={() => select(option.id)}
            >
              <span className="option-key">{String.fromCharCode(65 + index)}</span>
              <SpokenMaths text={option.text} />
              {answered && selected === option.id && !result.pendingReview && (
                <span className="option-status">
                  {result.correct ? <CheckCircle size={18} weight="fill" aria-hidden /> : <XCircle size={18} weight="fill" aria-hidden />}
                  {result.correct ? "Correct" : "Your answer"}
                </span>
              )}
            </button>
          ))}
        </div>
      ) : (
        <label className="numeric-answer">
          <span className="sr-only">Your answer</span>
          <input
            type="text"
            inputMode="decimal"
            value={value}
            disabled={answered || pending}
            onChange={(e) => changeValue(e.target.value)}
            placeholder="Type your answer"
          />
        </label>
      )}

      {!deferFeedback && (calculator || aidAfter || (aidBefore && !answered)) && (
        <div className="qc-aids">
          {!answered && !pending && aidBefore}
          {calculator && <CalculatorButton />}
          {aidAfter}
        </div>
      )}

      {failed && !answered && (
        <div className="qc-failed" role="alert">
          <p>{failed.line}</p>
          {asks && (
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => check(failed.level)} disabled={pending || !hasAnswer}>
              Try again
            </button>
          )}
        </div>
      )}

      {asks && !answered && <ConfidenceChips waiting={!hasAnswer} pending={pending} chosen={confidence} onChoose={check} />}

      {!deferFeedback && !asks && !answered && (
        <button
          type="button"
          className="primary-action"
          onClick={() => check()}
          disabled={pending || !hasAnswer}
        >
          {pending ? "Checking…" : failed ? "Try again" : "Check answer"}
        </button>
      )}

      {answered && (
        <div className="feedback" role="status">
          <p className="feedback-verdict">
            {result.pendingReview
              ? "Submitted — compare your answer with the explanation below"
              : result.correct
                ? "Correct"
                : <>Not quite — the answer is <MathText text={result.correctAnswerLabel} /></>}
            {confidence && !result.pendingReview && (
              <span className="conf-echo">
                <ConfidenceMeter level={confidence} />
                You said {CONFIDENCE_LEVELS[confidence - 1].label.toLowerCase()}
              </span>
            )}
          </p>
          {result.confidenceNote && <p className={`conf-note is-${result.confidenceNote.tone}`}>{result.confidenceNote.text}</p>}
          {result.distractorNote && (
            <p className="feedback-distractor">
              <SpokenMaths text={result.distractorNote} />
            </p>
          )}
          {result.misconception && <MisconceptionNote note={result.misconception} />}
          <p className="feedback-explanation">
            <SpokenMaths text={result.explanation} />
          </p>
          {!result.pendingReview && result.masteryDelta !== undefined && result.masteryScore !== undefined && (
            <p className="feedback-mastery">
              {describeMasteryChange(result.masteryDelta, result.masteryScore)}
              {(result.xpAwarded ?? 0) > 0 && ` · +${result.xpAwarded} XP`}
            </p>
          )}
          {links?.(result)}
          {result.notebookNote && (
            <p className={`feedback-notebook is-${result.notebookOutcome ?? "unchanged"}`}>{result.notebookNote}</p>
          )}
          {help?.(hasOptions ? { optionId: selected ?? undefined } : { value })}
        </div>
      )}
    </div>
  );
}

/** After checking, the chosen option shows the verdict (icon and word, never colour alone) and the rest are dimmed. */
function optionClass(isSelected: boolean, result: CardResult | null): string {
  if (!result) return `option ${isSelected ? "is-selected" : ""}`;
  if (!isSelected) return "option is-disabled";
  if (result.pendingReview) return "option is-selected";
  return `option ${result.correct ? "is-correct" : "is-incorrect"}`;
}
