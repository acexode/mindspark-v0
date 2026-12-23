"use client";

import { useState, useTransition } from "react";
import { CheckCircle, Quotes, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import { calculatorHelps } from "@/lib/domain/calculator/calculator-helps";
import type { PublicMaterialQuestion } from "@/lib/domain/materials/questions";
import { checkMaterialAnswer, type CheckResult } from "@/features/study-lab/server/actions";

interface Props {
  materialId: string;
  questions: PublicMaterialQuestion[];
  /** Whether the latest attempt on each question, from an earlier visit, was right. */
  earlier: Record<string, boolean>;
}

type Answered = Extract<CheckResult, { ok: true }> & { chosen: number };

/** Practice on the generated questions. Each is graded on the server; the key is only revealed in the result. */
export function MaterialQuestions({ materialId, questions, earlier }: Props) {
  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [answered, setAnswered] = useState<Record<string, Answered>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const done = Object.values(answered);
  const right = done.filter((a) => a.correct).length;

  function check(question: PublicMaterialQuestion) {
    const index = chosen[question.id];
    if (index === undefined) return;
    setError(null);
    startTransition(async () => {
      const result = await checkMaterialAnswer(materialId, question.id, index);
      if (!result.ok) return setError(result.message);
      setAnswered((current) => ({ ...current, [question.id]: { ...result, chosen: index } }));
    });
  }

  return (
    <div className="material-questions">
      {done.length > 0 && (
        <p className="material-questions__score" role="status">
          {right} of {done.length} answered correctly
          {done.length < questions.length ? ` · ${questions.length - done.length} to go` : ""}
        </p>
      )}
      {error && <p className="banner banner--error">{error}</p>}

      <ol className="material-questions__list">
        {questions.map((question, number) => {
          const result = answered[question.id];
          return (
            <li key={question.id} className="card card--padded material-question">
              <p className="material-question__stem">
                <span className="material-question__number">{number + 1}</span>
                <MathText text={question.stem} />
              </p>
              {!result && earlier[question.id] !== undefined && (
                <p className="text-xs text-muted">{earlier[question.id] ? "You got this right last time." : "You missed this one last time."}</p>
              )}
              <div className="option-list" role="radiogroup" aria-label={`Answers for question ${number + 1}`}>
                {question.options.map((option, i) => {
                  const state = !result ? (chosen[question.id] === i ? "is-selected" : "") : i === result.correctIndex ? "is-correct" : i === result.chosen ? "is-incorrect" : "is-disabled";
                  return (
                    <button
                      key={i}
                      type="button"
                      role="radio"
                      aria-checked={chosen[question.id] === i}
                      disabled={Boolean(result) || pending}
                      className={`option ${state}`}
                      onClick={() => setChosen((c) => ({ ...c, [question.id]: i }))}
                    >
                      <span className="option-key">{String.fromCharCode(65 + i)}</span>
                      <MathText text={option} />
                      {result && i === result.correctIndex && (
                        <span className="option-status">
                          <CheckCircle size={18} weight="fill" aria-hidden /> Correct answer
                        </span>
                      )}
                      {result && !result.correct && i === result.chosen && (
                        <span className="option-status">
                          <XCircle size={18} weight="fill" aria-hidden /> Your answer
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {!result && calculatorHelps({ stem: question.stem, options: question.options.map((text) => ({ text })) }) && (
                <div className="qc-aids">
                  <CalculatorButton />
                </div>
              )}
              {!result ? (
                <button type="button" className="btn btn--primary btn--sm material-question__check" disabled={chosen[question.id] === undefined || pending} onClick={() => check(question)}>
                  {pending ? "Checking…" : "Check answer"}
                </button>
              ) : (
                <div className="feedback" role="status">
                  <p className="feedback-verdict">{result.correct ? "Correct" : "Not quite"}</p>
                  <p className="feedback-explanation">
                    <MathText text={result.explanation} />
                  </p>
                  <blockquote className="material-question__source">
                    <Quotes size={14} aria-hidden /> From your material: “{result.evidence}”
                  </blockquote>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
