"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CheckCircle, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { checkNovelAnswer } from "@/features/utme/server/novel-actions";
import type { PracticeFeedback } from "@/features/utme/server/practice-actions";
import type { PublicPaperQuestion } from "@/lib/server/utme/bank";
import { QuestionView } from "./exam/question-view";

const KEYS: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };

interface Props {
  title: string;
  questions: PublicPaperQuestion[];
  /** Where the done screen sends the student next, e.g. the following chapter. */
  next: { href: string; label: string } | null;
}

/** Set-novel practice: one question at a time with the answer and the reason straight away. */
export function NovelQuiz({ title, questions, next }: Props) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | undefined>();
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(null);
  const [right, setRight] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const question = questions[index];

  const submit = useCallback(
    async (optionId: string) => {
      if (!question || feedback || busy) return;
      setSelected(optionId);
      setBusy(true);
      const r = await checkNovelAnswer(question.id, optionId);
      setBusy(false);
      if (!r.ok) return setError(r.message);
      setFeedback(r.feedback);
      if (r.feedback.correct) setRight((n) => n + 1);
    },
    [busy, feedback, question],
  );
  const advance = useCallback(() => {
    setFeedback(null);
    setSelected(undefined);
    setIndex((i) => i + 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !question) return;
      const k = e.key.toLowerCase();
      if (!feedback && k in KEYS && question.options?.[KEYS[k]]) void submit(question.options[KEYS[k]].id);
      else if (feedback && (e.key === "Enter" || k === "n")) advance();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advance, feedback, question, submit]);

  if (error) return <p className="novel-quiz__error">{error}</p>;

  if (!question) {
    return (
      <div className="card practice-done">
        <span className="eyebrow">{title}</span>
        <h1>
          {right} of {questions.length} right
        </h1>
        <p>{right === questions.length ? "Every one. Move on to the next chapter." : "Reread the chapter notes for the ones you missed, then try again."}</p>
        <div className="utme-card__actions">
          {next && (
            <Link className="btn btn--primary btn--lg" href={next.href}>
              {next.label}
            </Link>
          )}
          <Link className="btn btn--secondary btn--lg" href="/utme/novel">
            Back to the novel
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="card practice__card" key={question.id}>
      <QuestionView question={question} passage={null} number={index + 1} total={questions.length} selected={selected} onSelect={submit} reveal={feedback ? { correctOptionId: feedback.correctOptionId } : null} />
      {feedback && (
        <div className="practice__feedback" data-correct={feedback.correct || undefined} role="status">
          <div className="practice__verdict">
            {feedback.correct ? <CheckCircle size={22} weight="fill" aria-hidden="true" /> : <XCircle size={22} weight="fill" aria-hidden="true" />}
            <b>{feedback.correct ? "Correct" : "Not quite"}</b>
          </div>
          {feedback.distractorNote && (
            <p className="practice__note">
              <MathText text={feedback.distractorNote} />
            </p>
          )}
          <p>
            <MathText text={feedback.explanation} />
          </p>
          <button type="button" className="btn btn--primary" onClick={advance} autoFocus>
            {index + 1 === questions.length ? "Finish" : "Next question"} <ArrowRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
