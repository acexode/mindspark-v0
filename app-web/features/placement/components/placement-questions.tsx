"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import { WithPassage } from "@/features/practice/components/with-passage";
import type { PlacementQuestionView } from "@/lib/server/placement/service";
import { answerPlacement } from "../server/actions";

const NOT_LEARNT = "not-learnt";

/** One question at a time. Moves on without saying right or wrong: the answers find a starting point, nothing else. */
export function PlacementQuestions({ subjectId, subjectName, slug, first }: { subjectId: string; subjectName: string; slug: string; first: PlacementQuestionView }) {
  const [view, setView] = useState(first);
  const [choice, setChoice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [finished, setFinished] = useState(false);
  const [pending, startTransition] = useTransition();
  const stem = useRef<HTMLLegendElement>(null);
  const router = useRouter();
  const reading = useRef<HTMLParagraphElement>(null);
  const { question, passage } = view;
  const busy = pending || finished;

  // The next question replaces this one in place, so focus goes to it: a screen reader reads it, and Tab reaches its
  // options. A new passage comes before its question, so there focus goes to the line above the passage instead.
  const shown = useRef({ question: question.id, passage: passage?.id });
  useEffect(() => {
    if (shown.current.question === question.id) return;
    const newPassage = passage !== undefined && shown.current.passage !== passage.id;
    shown.current = { question: question.id, passage: passage?.id };
    if (!newPassage) return stem.current?.focus();
    window.scrollTo({ top: 0 });
    reading.current?.focus({ preventScroll: true });
  }, [question.id, passage]);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!choice || busy) return;
    setFailed(false);
    startTransition(async () => {
      const step = await answerPlacement({ subjectId, questionId: question.id, optionId: choice === NOT_LEARNT ? null : choice }).catch(() => null);
      if (!step?.ok) return setFailed(true);
      if (!step.next) {
        setFinished(true);
        router.replace(`/placement/${slug}/result` as Route);
        return;
      }
      setChoice(null);
      setView(step.next);
    });
  }

  return (
    <section className="page pl-page pl-check">
      <header className="pl-check__head">
        <p>
          <strong>
            Question {view.number} <span>of about {view.about}</span>
          </strong>
          <span>
            {subjectName}: {view.topicName}
          </span>
        </p>
        <Link className="pl-quiet" href="/home">
          Stop for now
        </Link>
        <div className="pl-progress" aria-hidden>
          <span style={{ width: `${((view.number - 1) / view.about) * 100}%` }} />
        </div>
      </header>

      {passage && (
        <p ref={reading} tabIndex={-1} className="pl-reading">
          Read this first, then answer two or three short questions about it. It stays here while you answer.
        </p>
      )}
      <WithPassage question={question} passages={passage && { [passage.id]: passage }}>
        <form key={question.id} data-question-id={question.id} className="pl-question" onSubmit={submit}>
          <fieldset disabled={busy}>
            <legend ref={stem} tabIndex={-1} className="question-stem">
              <span className="sr-only">Question {view.number}. </span>
              <MathText text={question.stem} />
            </legend>
            {question.media && <QuestionFigure media={question.media} />}
            <div className="option-list">
              {(question.options ?? []).map((option, i) => (
                <label key={option.id} className={`option ${choice === option.id ? "is-selected" : ""}`} data-option-id={option.id}>
                  <input className="sr-only" type="radio" name="choice" value={option.id} checked={choice === option.id} onChange={() => setChoice(option.id)} />
                  <span className="option-key" aria-hidden>
                    {String.fromCharCode(65 + i)}
                  </span>
                  <MathText text={option.text} />
                </label>
              ))}
              <label className={`option pl-new ${choice === NOT_LEARNT ? "is-selected" : ""}`}>
                <input className="sr-only" type="radio" name="choice" value={NOT_LEARNT} checked={choice === NOT_LEARNT} onChange={() => setChoice(NOT_LEARNT)} />
                I haven’t learnt this yet
              </label>
            </div>
          </fieldset>
          <div className="pl-actions">
            <button type="submit" className="primary-action" disabled={!choice || busy}>
              {finished ? "Finding your place…" : pending ? "Saving…" : "Next"}
            </button>
            {failed && (
              <p role="alert" className="pl-failed">
                That did not save. Check your connection, then press Next again.
              </p>
            )}
          </div>
        </form>
      </WithPassage>
    </section>
  );
}
