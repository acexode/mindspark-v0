"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import type { CSSProperties } from "react";
import { ArrowRight, Sparkle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { QuestionTools } from "@/features/calculator/components/question-tools";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { InlineMedia, Passage } from "@/lib/content/schema";
import type { AiMarking } from "@/lib/domain/ssce/ai-marking";
import {
  revealTheoryKey,
  saveTheoryMarks,
  suggestTheoryMarks,
  type TheoryKey,
} from "@/features/ssce/server/theory-actions";
import { MarkingGuide } from "./marking-guide";

interface Props {
  question: {
    id: string;
    stem: string;
    media?: InlineMedia;
    lineTitle: string;
    board: string;
  };
  passage: Passage | null;
  marks: number;
  suggestedMinutes: number;
  aiAvailable: boolean;
  accent: string;
  nextHref: string;
  previous: { marks: number; at: string } | null;
}

type Stage = "writing" | "marking" | "saved";

/** Write, then mark against the guide point by point. The guide comes from the server only after the answer exists. */
export function TheoryWorkspace({
  question,
  passage,
  marks,
  suggestedMinutes,
  aiAvailable,
  accent,
  nextHref,
  previous,
}: Props) {
  const draftKey = `ssce-draft:${question.id}`;
  const [answer, setAnswer] = useState("");
  const [stage, setStage] = useState<Stage>("writing");
  const [key, setKey] = useState<TheoryKey | null>(null);
  const [awarded, setAwarded] = useState<Set<number>>(new Set());
  const [ai, setAi] = useState<AiMarking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ marks: number; outOf: number } | null>(
    null,
  );
  const [elapsed, setElapsed] = useState(0);
  const [pending, start] = useTransition();

  // A draft survives a closed lid or a reload; it is cleared once the marks are saved. It is written as the student types
  // and not in an effect, which would overwrite it with an empty answer before it had been read.
  useEffect(
    () => setAnswer(window.localStorage.getItem(draftKey) ?? ""),
    [draftKey],
  );
  const write = (text: string) => {
    setAnswer(text);
    window.localStorage.setItem(draftKey, text);
  };
  useEffect(() => {
    if (stage !== "writing") return;
    const t = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [stage]);

  const words = useMemo(
    () => (answer.trim() ? answer.trim().split(/\s+/).length : 0),
    [answer],
  );
  const minutes = Math.floor(elapsed / 60);

  const reveal = () =>
    start(async () => {
      setError(null);
      const r = await revealTheoryKey(question.id, answer);
      if (!r.ok) return setError(r.message);
      setKey(r.key);
      setStage("marking");
    });
  const suggest = () =>
    start(async () => {
      setError(null);
      const r = await suggestTheoryMarks(question.id, answer);
      if (!r.ok) return setError(r.message);
      setAi(r.marking);
      setAwarded(
        new Set(r.marking.points.filter((p) => p.met).map((p) => p.index)),
      );
    });
  const save = () =>
    start(async () => {
      setError(null);
      const r = await saveTheoryMarks(
        question.id,
        answer,
        [...awarded],
        ai ? "ai" : "self",
      );
      if (!r.ok) return setError(r.message);
      window.localStorage.removeItem(draftKey);
      setResult({ marks: r.marks, outOf: r.outOf });
      setStage("saved");
    });
  const toggle = (i: number) =>
    setAwarded((cur) => {
      const next = new Set(cur);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div
      className="theory"
      style={{ "--s": accent } as CSSProperties}
      data-stage={stage}
    >
      <article className="card theory__question subject">
        <div className="theory__meta">
          <span className="qv__line">{question.lineTitle}</span>
          <span className="theory__marks num">{marks} marks</span>
        </div>
        {passage && (
          <details className="theory__passage" open={stage === "writing"}>
            <summary>{passage.title}</summary>
            <div className="qv-passage__text">
              <MathText text={passage.text} />
            </div>
          </details>
        )}
        <div className="theory__stem">
          <MathText text={question.stem} />
        </div>
        {question.media && <QuestionFigure media={question.media} />}
        <QuestionTools question={{ stem: question.stem, passageId: passage?.id }} />
        <p className="theory__fine">
          {question.board}-style practice question, written by Mindspark. Not
          from a real paper.
          {previous && ` Last time: ${previous.marks} of ${marks}.`}
        </p>
      </article>

      <div className="theory__work">
        <section className="card theory__answer" aria-label="Your answer">
          <div className="theory__answer-head">
            <h2>{stage === "writing" ? "Your answer" : "What you wrote"}</h2>
            <span
              className="theory__clock num"
              data-over={minutes >= suggestedMinutes || undefined}
              title={`Aim for about ${suggestedMinutes} minutes, as in the exam`}
            >
              {minutes} / {suggestedMinutes} min
            </span>
          </div>
          <textarea
            className="theory__input"
            value={answer}
            onChange={(e) => write(e.target.value)}
            readOnly={stage !== "writing"}
            placeholder="Write it as you would in the exam: definitions, working, units, labelled parts (a), (b)…"
            aria-label="Your answer"
            spellCheck
          />
          {stage === "writing" && (
            <div className="theory__actions">
              <span className="theory__count num">{words} words</span>
              <button
                type="button"
                className="btn btn--primary"
                onClick={reveal}
                disabled={pending}
              >
                {pending
                  ? "Opening the guide…"
                  : "I’m done: show the marking guide"}
              </button>
            </div>
          )}
        </section>

        {key && (
          <section
            className="card theory__marking"
            aria-labelledby="guide-title"
          >
            <div className="theory__answer-head">
              <h2 id="guide-title">Mark your answer</h2>
              <span className="theory__tally num">
                {awarded.size} <span>/ {key.guide.length}</span>
              </span>
            </div>
            <p className="theory__hint">
              Tick a point only if your answer really says it. Examiners give no
              marks for what they cannot see written.
            </p>
            {aiAvailable && stage === "marking" && !ai && (
              <button
                type="button"
                className="btn btn--secondary theory__ai"
                onClick={suggest}
                disabled={pending}
              >
                <Sparkle size={16} weight="fill" aria-hidden="true" />{" "}
                {pending
                  ? "Asking the online marker…"
                  : "Suggest marks with AI"}
              </button>
            )}
            {ai && (
              <p className="theory__ai-note" role="status">
                <Sparkle size={14} weight="fill" aria-hidden="true" />{" "}
                <b>AI suggestion, check it.</b>{" "}
                {ai.comment ||
                  "Change any tick you disagree with before saving."}
              </p>
            )}
            <MarkingGuide
              guide={key.guide}
              awarded={awarded}
              onToggle={toggle}
              ai={ai}
              locked={stage === "saved"}
            />
            <details className="theory__model">
              <summary>Model answer</summary>
              <MathText text={key.modelAnswer} />
            </details>
            {stage === "marking" ? (
              <div className="theory__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={save}
                  disabled={pending}
                >
                  {pending
                    ? "Saving…"
                    : `Save ${awarded.size} of ${key.guide.length} marks`}
                </button>
              </div>
            ) : (
              result && (
                <div className="theory__result" role="status">
                  <b className="num">
                    {result.marks}/{result.outOf}
                  </b>
                  <span>
                    Saved. It counts toward your theory average and your course
                    progress.
                  </span>
                  <Link className="btn btn--primary" href={nextHref}>
                    Next question <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                </div>
              )
            )}
          </section>
        )}
        {error && (
          <p role="alert" className="field__error theory__error">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
