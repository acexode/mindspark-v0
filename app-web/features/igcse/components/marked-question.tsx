"use client";

import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { PublicPaperPart, PublicPaperQuestion } from "@/lib/content/paper-question-schema";
import { boxesOf, boxKey, partName } from "@/lib/domain/igcse/boxes";
import { readBox } from "@/lib/domain/igcse/typed";
import type { PartTicks } from "@/lib/domain/igcse/types";
import type { MarkedPart } from "@/lib/server/igcse/marked";
import { hasContext, QuestionContext } from "./question-context";
import { RetypeAnswer } from "./retype-answer";
import { Working } from "./working";

interface Props {
  question: PublicPaperQuestion;
  number?: number;
  parts: MarkedPart[];
  answers: Readonly<Record<string, string>>;
  ticks: PartTicks;
  /** Not given once the marking is finished. */
  onTick?: (key: string, line: number) => void;
  onRetype?: (label: string, answers: Record<string, string>) => Promise<string | null>;
}

const VERDICT = { right: "Right", nearly: "Nearly", wrong: "Not right", blank: "Left blank", unreadable: "Not marked yet", own: "Yours to mark" } as const;

/** What was typed, drawn as maths where it could be read. */
function Typed({ questionId, part, answers }: { questionId: string; part: PublicPaperPart; answers: Readonly<Record<string, string>> }) {
  const { answer } = part;
  if (answer.kind === "written") return <>On your paper</>;
  const texts = Array.from({ length: boxesOf(answer) }, (_, i) => answers[boxKey(questionId, part.label, i)] ?? "");
  if (texts.every((t) => t.trim() === "")) return <>Nothing typed</>;
  if (answer.kind === "choice") return <MathText text={answer.options[Number(texts[0])] ?? ""} />;
  const after = "after" in answer && answer.after ? ` ${answer.after}` : "";
  return (
    <>
      {texts.map((text, i) => {
        const read = readBox(answer, text);
        const label = answer.kind === "numbers" ? answer.labels?.[i] : undefined;
        return (
          <span key={i} className="ig-typed">
            {label && `${label}: `}
            {read?.ok ? <MathText text={`$${read.latex}$${after}`} /> : text || "–"}
          </span>
        );
      })}
    </>
  );
}

/** A question after marking: each part with the verdict, the right answer and the working, whose lines the student may claim. */
export function MarkedQuestion({ question, number, parts, answers, ticks, onTick, onRetype }: Props) {
  return (
    <div className="ig-q">
      {hasContext(question) && (
        <div className="ig-q__context">
          {number !== undefined && <b className="ig-q__number">{number}</b>}
          <QuestionContext question={question} />
        </div>
      )}
      <ol className="ig-parts">
        {question.parts.map((part, i) => {
          const { key, mark, scheme } = parts[i]!;
          const mine = ticks[key] ?? [];
          const got = mark.marks + mine.reduce((n, line) => n + (scheme?.working[line]?.marks ?? 0), 0);
          return (
            <li key={key} className="ig-part">
              {part.label ? <span className="ig-part__label">{partName(part.label)}</span> : number !== undefined && !hasContext(question) && <b className="ig-q__number">{number}</b>}
              <div className="ig-part__body">
                <p className="ig-part__prompt">
                  <MathText text={part.prompt} />
                </p>
                {part.media && <QuestionFigure media={part.media} />}
                <div className="ig-result" data-verdict={mark.verdict}>
                  <div className="ig-result__head">
                    <b>{VERDICT[mark.verdict]}</b>
                    <span className="ig-part__marks">
                      {mark.verdict === "unreadable" ? `${part.marks} waiting` : `${got} of ${part.marks}`}
                    </span>
                  </div>
                  <dl>
                    <div>
                      <dt>Your answer</dt>
                      <dd>
                        <Typed questionId={question.id} part={part} answers={answers} />
                      </dd>
                    </div>
                    {scheme && mark.verdict !== "right" && (
                      <div>
                        <dt>{mark.verdict === "own" ? "A full answer" : "The answer"}</dt>
                        <dd>
                          <MathText text={"latex" in scheme.answer ? `$${scheme.answer.latex}$${"after" in part.answer && part.answer.after ? ` ${part.answer.after}` : ""}` : scheme.answer.text} />
                        </dd>
                      </div>
                    )}
                  </dl>
                  {mark.note && mark.verdict !== "unreadable" && <p className="ig-result__note">{mark.note}</p>}
                  {mark.verdict === "unreadable" && onRetype && <RetypeAnswer questionId={question.id} part={part} initial={answers} onRetype={onRetype} />}
                  {scheme && <Working scheme={scheme} right={mark.verdict === "right"} nearly={mark.verdict === "nearly"} ticks={mine} name={partName(part.label)} onTick={onTick && ((line) => onTick(key, line))} />}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
