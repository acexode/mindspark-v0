"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Timer } from "@phosphor-icons/react";
import { ConfidenceChips } from "@/components/ui/confidence-chips";
import { QuestionView } from "@/features/utme/components/exam/question-view";
import { PracticeFeedbackPanel } from "@/features/utme/components/practice-feedback";
import { usePracticeAnswer } from "@/features/utme/components/use-practice-answer";
import type { ObjectiveSet } from "@/features/ssce/server/practice-actions";
import type { DrillAnswered, DrillOpened } from "@/features/exam-coach/server/drill-actions";
import type { ExamPracticeFeedback } from "@/lib/server/exams/feedback";
import { drillVerdict, summariseDrill } from "@/lib/domain/exam-analytics/drill";

type Open = (subjectId: string) => Promise<DrillOpened>;
type Grade = (drillId: string, questionId: string, optionId: string, confidence?: number) => Promise<DrillAnswered>;

interface Props {
  subjectId: string;
  subjectName: string;
  accent: string;
  /** Seconds a question, from the coach's plan. */
  pace: number;
  open: Open;
  grade: Grade;
  /** Keeps the finished drill with the score the server counted (finishUtmeDrill / finishSsceDrill). */
  finish: (drillId: string, seconds: number) => Promise<{ ok: boolean }>;
  backHref: string;
  backLabel: string;
}

/**
 * The coach's timed drill: ten questions, each with a clock that counts down from the pace. Running over is shown,
 * never punished: the answer is graded like any practice answer. Times stay in the browser, for the end screen only.
 */
export function TimedDrill({ subjectId, subjectName, accent, pace, open, grade, finish, backHref, backLabel }: Props) {
  const [set, setSet] = useState<ObjectiveSet | null>(null);
  const [drillId, setDrillId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [results, setResults] = useState<Array<{ seconds: number; correct: boolean }>>([]);
  const [round, setRound] = useState(0);
  const opened = useRef(-1);
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsed;

  useEffect(() => {
    if (opened.current === round) return;
    opened.current = round;
    void open(subjectId).then((r) => {
      if (!r.ok) return setError(r.message);
      setDrillId(r.drillId);
      setSet(r.set);
    });
  }, [open, round, subjectId]);

  const question = set?.questions[index];
  const onGraded = useCallback((f: ExamPracticeFeedback) => setResults((r) => [...r, { seconds: elapsedRef.current, correct: f.correct }]), []);
  const advance = useCallback(() => setIndex((i) => i + 1), []);
  const gradeHere = useCallback((questionId: string, optionId: string, confidence?: number) => grade(drillId, questionId, optionId, confidence), [grade, drillId]);
  const answer = usePracticeAnswer(question, gradeHere, onGraded, setError, advance);
  const { feedback, next } = answer;
  useEffect(() => setElapsed(0), [question]);
  const running = Boolean(question) && !feedback && !answer.waitingForRating;
  const done = Boolean(set) && !question && results.length > 0;
  const recorded = useRef(-1);
  useEffect(() => {
    if (!done || recorded.current === round) return;
    recorded.current = round;
    void finish(drillId, pace);
  }, [done, drillId, finish, pace, round]);
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [running]);

  if (error) {
    return (
      <div className="card utme-card">
        <h1 className="heading-2">{error}</h1>
        <Link className="btn btn--primary" href={backHref} style={{ justifySelf: "start" }}>
          {backLabel}
        </Link>
      </div>
    );
  }
  if (!set) return <div className="practice-loading" aria-busy="true">Choosing questions…</div>;

  const total = set.questions.length;
  if (!question) {
    const summary = summariseDrill(results, pace);
    return (
      <div className="card practice-done drill-done">
        <span className="eyebrow">
          {subjectName} · timed drill at {pace} seconds
        </span>
        <h1>
          {summary.right} of {summary.answered} right
        </h1>
        <p>{drillVerdict(summary, pace)} Every answer has gone into your progress like any practice; nothing was taken off for time.</p>
        <div className="utme-card__actions">
          <button
            type="button"
            className="btn btn--primary btn--lg"
            onClick={() => {
              setSet(null);
              setIndex(0);
              setResults([]);
              setRound((r) => r + 1);
            }}
          >
            Ten more at this pace
          </button>
          <Link className="btn btn--secondary btn--lg" href={backHref}>
            {backLabel}
          </Link>
        </div>
      </div>
    );
  }

  const left = pace - elapsed;
  return (
    <div className="practice drill" style={{ "--s": accent, "--left": Math.max(0, left / pace) } as CSSProperties}>
      <header className="practice__bar">
        <div>
          <span className="eyebrow">
            {subjectName} · timed drill at {pace} seconds a question
          </span>
          <div className="practice__progress" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index}>
            <span style={{ width: `${(index / total) * 100}%` }} />
          </div>
        </div>
        <div className="practice__count num">
          {index + 1} <span>/ {total}</span>
        </div>
        <div className="drill__clock num" data-over={left < 0 || undefined} role="timer" aria-label={left >= 0 ? `${left} seconds left at your pace` : `${-left} seconds over your pace`}>
          <Timer size={16} weight="bold" aria-hidden="true" />
          {left >= 0 ? `${left}s` : `+${-left}s`}
          <span className="drill__drain" aria-hidden="true" />
        </div>
      </header>

      <div className="card practice__card subject" key={question.id}>
        <QuestionView
          question={question}
          passage={question.passageId ? (set.passages[question.passageId] ?? null) : null}
          number={index + 1}
          total={total}
          selected={answer.selected}
          onSelect={answer.pick}
          reveal={feedback ? { correctOptionId: feedback.correctOptionId } : null}
        />
        {answer.asks && !feedback && <ConfidenceChips waiting={!answer.selected} pending={answer.busy} chosen={answer.confidence} onChoose={answer.rate} />}
        {feedback && <PracticeFeedbackPanel feedback={feedback} confidence={answer.confidence} last={index + 1 === total} onNext={next} />}
      </div>
    </div>
  );
}
