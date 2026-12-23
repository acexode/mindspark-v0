"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { ArrowRight, CheckCircle, XCircle } from "@phosphor-icons/react";
import { QuestionTools } from "@/features/calculator/components/question-tools";
import { MathText } from "@/components/ui/math-text";
import { answerPractice, openToday, type PracticeFeedback, type TodayPayload } from "@/features/utme/server/practice-actions";
import type { UtmeSubjectMeta } from "@/lib/server/utme/service";
import { QuestionView } from "./exam/question-view";

/** Shown in the empty calculator: this one does more than the one on the day. */
const JAMB_CALCULATOR = "In the JAMB exam the calculator is a simple one, with no sin, cos or log. Use this one to check your working.";

const PACE = 40;
const KEYS: Record<string, number> = { a: 0, b: 1, c: 2, d: 3 };

/** Today's set, one question at a time with immediate feedback, at the exam's 40-second pace. */
export function PracticeRunner({ subjects }: { subjects: UtmeSubjectMeta[] }) {
  const [today, setToday] = useState<TodayPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<string | undefined>();
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(null);
  const [right, setRight] = useState(0);
  const [answeredNow, setAnsweredNow] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void openToday().then((r) => {
      if (!r.ok) return setError(r.message);
      setToday(r.today);
      setIndex(Math.min(r.today.doneIds.length, r.today.questions.length));
    });
  }, []);

  const question = today?.questions[index];
  useEffect(() => setElapsed(0), [question]);
  const answered = feedback !== null;
  useEffect(() => {
    if (!question || answered) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [question, answered]);

  const submit = useCallback(
    async (optionId: string) => {
      if (!question || feedback || busy) return;
      setSelected(optionId);
      setBusy(true);
      const r = await answerPractice(question.id, optionId);
      setBusy(false);
      if (!r.ok) return setError(r.message);
      setFeedback(r.feedback);
      setAnsweredNow((n) => n + 1);
      if (r.feedback.correct) setRight((n) => n + 1);
    },
    [busy, feedback, question],
  );
  const next = useCallback(() => {
    setFeedback(null);
    setSelected(undefined);
    setIndex((i) => i + 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !question) return;
      const k = e.key.toLowerCase();
      if (!feedback && k in KEYS && question.options?.[KEYS[k]]) submit(question.options[KEYS[k]].id);
      else if (feedback && (e.key === "Enter" || k === "n")) next();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [feedback, next, question, submit]);

  if (error) {
    return (
      <section className="page utme">
        <div className="card utme-card">
          <h1 className="heading-2">{error}</h1>
          <Link className="btn btn--primary" href="/utme" style={{ justifySelf: "start" }}>
            Back to UTME
          </Link>
        </div>
      </section>
    );
  }
  if (!today) return <section className="page utme practice-loading" aria-busy="true">Building today’s set…</section>;

  const total = today.questions.length;
  const accentOf = (subjectId: string) => subjects.find((s) => s.subjectId === subjectId)?.accent;
  const subjectOf = (questionSubtopic: string) => subjects.find((s) => questionSubtopic.startsWith(`${s.subjectId}.`));

  if (!question) {
    return (
      <section className="page utme">
        <div className="card practice-done">
          <span className="eyebrow">Today’s set complete</span>
          <h1>{answeredNow > 0 ? `${right} of ${answeredNow} right` : "All done for today"}</h1>
          <p>Mistakes come back tomorrow, then after 3 and 7 days. Your predicted score has been updated.</p>
          <div className="utme-card__actions">
            <Link className="btn btn--primary btn--lg" href="/utme">
              See my updated score
            </Link>
            <Link className="btn btn--secondary btn--lg" href="/utme/mock">
              Sit a mock
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const subject = subjectOf(question.subtopicId);
  const isReview = index < today.reviewCount;
  return (
    <section className="page utme practice" style={{ "--s": subject?.accent } as CSSProperties}>
      <header className="practice__bar">
        <div>
          <span className="eyebrow">{isReview ? "Review · a question you missed before" : "Today’s set"}</span>
          <div className="practice__progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index}>
            <span style={{ width: `${(index / total) * 100}%` }} />
          </div>
        </div>
        <div className="practice__count num">
          {index + 1} <span>/ {total}</span>
        </div>
        <div className="practice__pace num" data-over={elapsed > PACE || undefined} title="The exam allows about 40 seconds a question">
          {elapsed}s
        </div>
      </header>

      <div className="practice__chips">
        {today.focus.map((f) => (
          <span key={f.lineId} className="utme-chip" style={{ "--s": accentOf(f.subjectId) } as CSSProperties}>
            <span className="utme-chip__dot" /> {f.title}
          </span>
        ))}
      </div>

      <div className="card practice__card subject" key={question.id}>
        <QuestionView
          question={question}
          passage={question.passageId ? (today.passages[question.passageId] ?? null) : null}
          number={index + 1}
          total={total}
          selected={selected}
          onSelect={submit}
          reveal={feedback ? { correctOptionId: feedback.correctOptionId } : null}
        />
        <QuestionTools question={question} calculatorNote={JAMB_CALCULATOR} />
        {feedback && (
          <div className="practice__feedback" data-correct={feedback.correct || undefined} role="status">
            <div className="practice__verdict">
              {feedback.correct ? <CheckCircle size={22} weight="fill" aria-hidden="true" /> : <XCircle size={22} weight="fill" aria-hidden="true" />}
              <b>{feedback.correct ? "Correct" : "Not quite"}</b>
              {!feedback.correct && <span>This one comes back tomorrow.</span>}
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
    </section>
  );
}
