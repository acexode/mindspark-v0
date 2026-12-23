"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { SketchIt } from "@/features/board/components/sketch-it";
import { sketchHelps } from "@/lib/domain/board/sketchable";
import { ConfidenceChips } from "@/components/ui/confidence-chips";
import { QuestionView } from "@/features/utme/components/exam/question-view";
import { PracticeFeedbackPanel } from "@/features/utme/components/practice-feedback";
import { usePracticeAnswer } from "@/features/utme/components/use-practice-answer";
import { PatternCheckCard } from "@/features/mistakes/components/patterns/pattern-check-card";
import { answerObjective, openObjectiveSet, type ObjectiveFeedback, type ObjectiveSet } from "@/features/ssce/server/practice-actions";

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
  const [right, setRight] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [round, setRound] = useState(0);
  const opened = useRef(-1);

  useEffect(() => {
    if (opened.current === round) return;
    opened.current = round;
    void openObjectiveSet(subjectId, lineId).then((r) => (r.ok ? setSet(r.set) : setError(r.message)));
  }, [lineId, round, subjectId]);

  const question = set?.questions[index];
  const onGraded = useCallback((feedback: ObjectiveFeedback) => {
    if (feedback.correct) setRight((n) => n + 1);
  }, []);
  const advance = useCallback(() => setIndex((i) => i + 1), []);
  const answer = usePracticeAnswer(question, answerObjective, onGraded, setError, advance);
  const { feedback, next } = answer;
  useEffect(() => setElapsed(0), [question]);
  const clockRunning = Boolean(question) && !feedback && !answer.waitingForRating;
  useEffect(() => {
    if (!clockRunning) return;
    const t = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(t);
  }, [clockRunning]);
  const again = () => {
    setSet(null);
    setIndex(0);
    setRight(0);
    setRound((r) => r + 1);
  };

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
        <PatternCheckCard />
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
          selected={answer.selected}
          onSelect={answer.pick}
          reveal={feedback ? { correctOptionId: feedback.correctOptionId } : null}
        />
        {sketchHelps(question) && (
          <div className="qc-aids">
            <SketchIt key={question.id} link={{ kind: "question", ref: question.id }} />
          </div>
        )}
        {answer.asks && !feedback && (
          <ConfidenceChips waiting={!answer.selected} pending={answer.busy} chosen={answer.confidence} onChoose={answer.rate} />
        )}
        {feedback && (
          <PracticeFeedbackPanel feedback={feedback} confidence={answer.confidence} last={index + 1 === total} onNext={next} />
        )}
      </div>
    </div>
  );
}
