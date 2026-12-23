"use client";

import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import { ConstructionLink, type ConstructionOffer } from "@/features/board/components/construction-link";
import { SketchIt } from "@/features/board/components/sketch-it";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import type { InlineMedia, Passage } from "@/lib/content/schema";
import { sketchHelps } from "@/lib/domain/board/sketchable";
import { calculatorHelps } from "@/lib/domain/calculator/calculator-helps";

export interface TheoryQuestionProps {
  question: { id: string; stem: string; media?: InlineMedia; lineTitle: string; board: string };
  passage: Passage | null;
  marks: number;
  previous: { marks: number; at: string } | null;
  /** The Board's task for a question about a construction. */
  construction: ConstructionOffer | null;
}

/** The question, with a sketch to think on and, for a construction, the Board. */
export function TheoryQuestion({ question, passage, marks, previous, construction, writing }: TheoryQuestionProps & { writing: boolean }) {
  // Until the answer is written the task keeps its steps back: they are what the marking guide asks for.
  const offer = construction && writing ? { ...construction, href: `${construction.href}?answer=${encodeURIComponent(question.id)}` } : construction;
  const sketch = sketchHelps({ stem: question.stem, media: question.media, passageId: passage?.id });
  const calculator = calculatorHelps({ stem: question.stem, passageId: passage?.id });
  return (
    <article className="card theory__question subject">
      <div className="theory__meta">
        <span className="qv__line">{question.lineTitle}</span>
        <span className="theory__marks num">{marks} marks</span>
      </div>
      {passage && (
        <details className="theory__passage" open={writing}>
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
      {(calculator || sketch || offer) && (
        <div className="qc-aids">
          {calculator && <CalculatorButton />}
          {sketch && <SketchIt link={{ kind: "question", ref: question.id }} />}
          <ConstructionLink construction={offer} />
        </div>
      )}
      <p className="theory__fine">
        {question.board}-style practice question, written by Mindspark. Not from a real paper.
        {previous && ` Last time: ${previous.marks} of ${marks}.`}
      </p>
    </article>
  );
}
