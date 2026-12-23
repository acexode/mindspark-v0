"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ArrowRight, CheckCircle, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { QuestionTools } from "@/features/calculator/components/question-tools";
import { QuestionView } from "@/features/utme/components/exam/question-view";
import { answerObjective, openObjectiveSet, type ObjectiveFeedback, type ObjectiveSet } from "@/features/ssce/server/practice-actions";

const KEYS: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };

interface Props {
  subjectId: string;
  subjectName: string;
  accent: string;
  slug: string;
  lineId?: string;
  lineTitle?: string;
  /** Seconds a question gets in the real objective paper. */
  pace: number;
}

/** Ten objective questions with feedback after each, at the paper's own pace. */
export function ObjectiveRunner({ subjectId, subjectName, accent, slug, lineId, lineTitle, pace }: Props) {
  const [set, setSet] = useState<ObjectiveSet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | undefined>();
  const [feedback, setFeedback] = useState<ObjectiveFeedback | null>(null);
  const [right, setRight] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [round, setRound] = useState(0);
  const opened = useRef(-1);

  useEffect(() => {
    if (opened.current === round) return;
    opened.current = round;
    void openObjectiveSet(subjectId, lineId).then((r) => (r.ok ? setSet(r.set) : setError(r.message)));
  }, [lineId, round, subjectId]);

  const question = set?.questions[index];
  useEffect(() => setElapsed(0), [question]);
  useEffect(() => {
    if (!question || feedback) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [question, feedback]);

  const submit = useCallback(
    async (optionId: string) => {
      if (!question || feedback || busy) return;
      setSelected(optionId);
      setBusy(true);
      const r = await answerObjective(question.id, optionId);
      setBusy(false);
      if (!r.ok) return setError(r.message);
      setFeedback(r.feedback);
      if (r.feedback.correct) setRight((n) => n + 1);
    },
    [busy, feedback, question],
  );
  const next = useCallback(() => {
    setFeedback(null);
    setSelected(undefined);
    setIndex((i) => i + 1);
  }, []);
  const again = () => {
    setSet(null);
    setIndex(0);
    setRight(0);
    setRound((r) => r + 1);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !question) return;
      const k = e.key.toLowerCase();
      if (!feedback && k in KEYS && question.options?.[KEYS[k]]) void submit(question.options[KEYS[k]].id);
      else if (feedback && (e.key === "Enter" || k === "n")) next();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [feedback, next, question, submit]);

  const back = `/ssce/${slug}`;
  if (error) {
    return (
      <div className="card utme-card">
        <h1 className="heading-2">{error}</h1>
        <Link className="btn btn--primary" href={back} style={{ justifySelf: "start" }}>
          Back to {subjectName}
        </Link>
      </div>
    );
  }
  if (!set) return <div className="practice-loading" aria-busy="true">Choosing questions…</div>;

  const total = set.questions.length;
  if (!question) {
    return (
      <div className="card practice-done">
        <span className="eyebrow">{lineTitle ?? subjectName} · set complete</span>
        <h1>
          {right} of {total} right
        </h1>
        <p>Every answer has gone into your objective estimate for {subjectName} and into your course progress.</p>
        <div className="utme-card__actions">
          <button type="button" className="btn btn--primary btn--lg" onClick={again}>
            Ten more
          </button>
          <Link className="btn btn--secondary btn--lg" href={back}>
            Back to {subjectName}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="practice" style={{ "--s": accent } as CSSProperties}>
      <header className="practice__bar">
        <div>
          <span className="eyebrow">{lineTitle ? `${subjectName} · ${lineTitle}` : `${subjectName} · mixed topics`}</span>
          <div className="practice__progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index}>
            <span style={{ width: `${(index / total) * 100}%` }} />
          </div>
        </div>
        <div className="practice__count num">
          {index + 1} <span>/ {total}</span>
        </div>
        <div className="practice__pace num" data-over={elapsed > pace || undefined} title={`The paper allows about ${pace} seconds a question`}>
          {elapsed}s
        </div>
      </header>

      <div className="card practice__card subject" key={question.id}>
        <QuestionView
          question={question}
          passage={question.passageId ? (set.passages[question.passageId] ?? null) : null}
          number={index + 1}
          total={total}
          selected={selected}
          onSelect={submit}
          reveal={feedback ? { correctOptionId: feedback.correctOptionId } : null}
        />
        <QuestionTools question={question} />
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
            <button type="button" className="btn btn--primary" onClick={next} autoFocus>
              {index + 1 === total ? "Finish" : "Next question"} <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
