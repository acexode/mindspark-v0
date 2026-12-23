"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { Route } from "next";
import { CheckCircle, Function as FunctionIcon, XCircle } from "@phosphor-icons/react";
import type { PublicQuestion } from "@/lib/content/schema";
import { MathText } from "@/components/ui/math-text";
import { SpokenMaths } from "@/components/ui/spoken-maths";
import { QuestionFigure } from "@/components/ui/question-figure";
import { mixOptions } from "@/lib/domain/assessment/option-order";
import { submitAnswer, type AnswerResult, type AnswerSurface } from "@/features/learning/server/answer-actions";
import { QuestionHelp } from "@/features/tutor/components/question-help";
import { ConfidenceChips, ConfidenceMeter } from "@/components/ui/confidence-chips";
import { useAsksConfidence } from "@/features/learning/components/confidence-context";
import { CONFIDENCE_LEVELS, type Confidence } from "@/lib/domain/confidence/confidence";
import { describeMasteryChange } from "@/lib/domain/mastery/describe";
import { MisconceptionNote } from "@/components/ui/misconception-note";
import { SketchIt } from "@/features/board/components/sketch-it";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { sketchHelps } from "@/lib/domain/board/sketchable";
import { calculatorHelps } from "@/lib/domain/calculator/calculator-helps";
import { ConstructionLink } from "@/features/board/components/construction-link";
import { ExperimentLink } from "@/features/labs/components/experiment-link";

interface QuestionCardProps {
  question: PublicQuestion;
  onAnswered?: (result: AnswerResult) => void;
  compact?: boolean;
  /** Quiz mode withholds feedback until the whole paper is submitted. */
  deferFeedback?: boolean;
  onSelectionChange?: (answer: { optionId?: string; value?: string }) => void;
  /** Where the card is shown, recorded with the answer in the evidence log. Defaults to practice. */
  surface?: Exclude<AnswerSurface, "workspace">;
  /** Where to work this question line by line, when it can be. Offered only before answering. */
  workspaceHref?: string;
  /**
   * A server action to grade with instead of `submitAnswer`, with the same shape (the misconception check binds its
   * id to one). It still grades on the server; the card never sees a key.
   */
  submit?: typeof submitAnswer;
}

export function QuestionCard({
  question,
  onAnswered,
  compact = false,
  deferFeedback = false,
  onSelectionChange,
  surface = "practice",
  workspaceHref,
  submit = submitAnswer,
}: QuestionCardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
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

  const working = surface === "practice" && !compact && Boolean(workspaceHref);
  // A lesson's checks stay bare; homework's compact cards are full practice questions.
  const sketch = !deferFeedback && (surface === "homework" || surface === "notebook" || (surface === "practice" && !compact)) && sketchHelps(question);
  const calculator = !deferFeedback && calculatorHelps(question);

  const hasOptions = options.length > 0;
  const answered = result !== null;

  function select(optionId: string) {
    if (answered) return;
    setSelected(optionId);
    onSelectionChange?.({ optionId });
  }

  function changeValue(next: string) {
    if (answered) return;
    setValue(next);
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
      const response = await submit(question.id, answer, { surface, ms, confidence: level });
      if ("error" in response) return;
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

      {!deferFeedback && (calculator || sketch || (working && !answered)) && (
        <div className="qc-aids">
          {working && !answered && !pending && (
            <Link className="qc-workspace-link" href={`${workspaceHref}?from=practice` as Route}>
              <FunctionIcon size={18} aria-hidden /> Work it out step by step
            </Link>
          )}
          {calculator && <CalculatorButton />}
          {sketch && <SketchIt key={question.id} link={{ kind: "question", ref: question.id }} />}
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
          {pending ? "Checking…" : "Check answer"}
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
          {!result.pendingReview && (
            <p className="feedback-mastery">
              {describeMasteryChange(result.masteryDelta, result.masteryScore)}
              {result.xpAwarded > 0 && ` · +${result.xpAwarded} XP`}
            </p>
          )}
          <ExperimentLink experiment={result.experiment} />
          <ConstructionLink construction={result.construction} />
          {result.notebookNote && (
            <p className={`feedback-notebook is-${result.notebookOutcome ?? "unchanged"}`}>{result.notebookNote}</p>
          )}
          <QuestionHelp
            questionId={question.id}
            subtopicId={question.subtopicId}
            surface="practice"
            answer={hasOptions ? { optionId: selected ?? undefined } : { value }}
          />
        </div>
      )}
    </div>
  );
}

/** After checking, the chosen option shows the verdict (icon and word, never colour alone) and the rest are dimmed. */
function optionClass(isSelected: boolean, result: AnswerResult | null): string {
  if (!result) return `option ${isSelected ? "is-selected" : ""}`;
  if (!isSelected) return "option is-disabled";
  if (result.pendingReview) return "option is-selected";
  return `option ${result.correct ? "is-correct" : "is-incorrect"}`;
}
