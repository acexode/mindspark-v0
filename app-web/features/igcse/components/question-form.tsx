"use client";

import { useState } from "react";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { PublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { partKey, partName } from "@/lib/domain/igcse/boxes";
import { AnswerField } from "./answer-field";
import { hasContext, QuestionContext } from "./question-context";

interface Props {
  question: PublicPaperQuestion;
  number?: number;
  answers: Readonly<Record<string, string>>;
  onChange: (box: string, text: string) => void;
}

/** One question as the paper prints it: what the parts share, then each part with its answer line and its marks in brackets. */
export function QuestionForm({ question, number, answers, onChange }: Props) {
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="ig-q">
      <div className="ig-q__grid" data-shared={hasContext(question) || undefined}>
        {hasContext(question) && (
          <div className="ig-q__context">
            {number !== undefined && <b className="ig-q__number">{number}</b>}
            <QuestionContext question={question} />
          </div>
        )}
        <ol className="ig-parts">
          {question.parts.map((part) => {
            const key = partKey(question.id, part.label);
            return (
              <li key={key} className="ig-part">
                {part.label ? <span className="ig-part__label">{partName(part.label)}</span> : number !== undefined && !hasContext(question) && <b className="ig-q__number">{number}</b>}
                <div className="ig-part__body">
                  <p className="ig-part__prompt">
                    <MathText text={part.prompt} />
                  </p>
                  {part.media && <QuestionFigure media={part.media} />}
                  <div className="ig-part__foot">
                    <AnswerField questionId={question.id} part={part} answers={answers} onChange={onChange} active={active} onActive={setActive} />
                    <span className="ig-part__marks" aria-label={`${part.marks} ${part.marks === 1 ? "mark" : "marks"}`}>
                      [{part.marks}]
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
