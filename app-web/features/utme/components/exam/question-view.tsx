"use client";

import { useEffect, useRef } from "react";
import { MathText } from "@/components/ui/math-text";
import { SpokenMaths } from "@/components/ui/spoken-maths";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { Passage } from "@/lib/content/schema";
import type { ExamQuestion } from "./types";

interface Props {
  question: ExamQuestion;
  passage: Passage | null;
  number: number;
  total: number;
  selected: string | undefined;
  onSelect: (optionId: string) => void;
  /** After answering in practice: which option was right, and whether the student got it. */
  reveal?: { correctOptionId: string } | null;
}

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

/** One question, with its passage alongside when it has one. Shared by the mock and daily practice. */
export function QuestionView({ question, passage, number, total, selected, onSelect, reveal }: Props) {
  const body = (
    <div className="qv">
      <div className="qv__meta">
        <span className="qv__number">
          Question <b>{number}</b> <span>of {total}</span>
        </span>
        {question.lineTitle && <span className="qv__line">{question.lineTitle}</span>}
      </div>
      <div className="qv__stem">
        <SpokenMaths text={question.stem} />
      </div>
      {question.media && <QuestionFigure media={question.media} />}
      <div className="qv__options" role="radiogroup" aria-label={`Options for question ${number}`}>
        {(question.options ?? []).map((option, i) => {
          const state = reveal
            ? option.id === reveal.correctOptionId
              ? "right"
              : option.id === selected
                ? "wrong"
                : undefined
            : undefined;
          return (
            <button
              type="button"
              role="radio"
              aria-checked={selected === option.id}
              key={option.id}
              className="qv__option"
              data-state={state}
              disabled={Boolean(reveal)}
              onClick={() => onSelect(option.id)}
            >
              <span className="qv__letter" aria-hidden="true">
                {LETTERS[i]}
              </span>
              <span className="qv__text">
                <SpokenMaths text={option.text} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (!passage) return body;
  const gap = passage.kind === "cloze" ? gapNumber(question.stem) : null;
  return (
    <div className="qv-split">
      <article className="qv-passage" aria-label={passage.title}>
        <span className="qv-passage__kind">{passage.kind === "cloze" ? "Cloze passage" : passage.kind === "reading-text" ? "Reading text" : "Comprehension passage"}</span>
        <h3>{passage.title}</h3>
        <div className="qv-passage__text">
          {passage.text.split(/\n{2,}/).map((p, i) => (
            <p key={i}>
              <PassageText text={p} currentGap={gap} />
            </p>
          ))}
        </div>
      </article>
      {body}
    </div>
  );
}

/** Cloze stems name their gap: "Choose the option that best fills gap 3." */
function gapNumber(stem: string): number | null {
  const match = /\bgap (\d+)\b/i.exec(stem);
  return match ? Number(match[1]) : null;
}

/** Passage text with cloze gaps (`__3__`) drawn as numbered blanks; the gap being asked about is marked. */
function PassageText({ text, currentGap }: { text: string; currentGap: number | null }) {
  const current = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [currentGap]);

  const parts = text.split(/__(\d+)__/);
  if (parts.length === 1) return <MathText text={text} />;
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part ? <MathText key={i} text={part} /> : null;
        const n = Number(part);
        const isCurrent = n === currentGap;
        return (
          <span key={i} ref={isCurrent ? current : undefined} className="qv-gap" data-current={isCurrent || undefined} aria-label={`gap ${n}`}>
            {n}
          </span>
        );
      })}
    </>
  );
}
