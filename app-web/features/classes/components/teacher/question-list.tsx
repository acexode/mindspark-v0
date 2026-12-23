import { Check } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { Question } from "@/lib/content/schema";
import type { QuestionResult } from "@/lib/domain/classes/analysis";
import { SwapButton } from "./swap-button";

interface Props {
  testId: string;
  questions: Question[];
  topicNames: Record<string, string>;
  /** Given for a draft: each question can be swapped. */
  canSwap?: boolean;
  /** Given after the test has closed. */
  results?: QuestionResult[];
}

/** The teacher's copy: every question with its answer marked and the explanation a fold away. */
export function QuestionList({ testId, questions, topicNames, canSwap, results }: Props) {
  return (
    <ol className="tch-questions">
      {questions.map((q, i) => {
        const result = results?.find((r) => r.id === q.id);
        return (
          <li key={q.id} id={`q${i + 1}`}>
            <div className="tch-questions__head">
              <span className="num">{i + 1}</span>
              <span>{topicNames[q.subtopicId]}</span>
              {canSwap && <SwapButton testId={testId} questionId={q.id} number={i + 1} />}
              {result && result.taken > 0 && (
                <b className="num">
                  {result.right} of {result.taken} right
                </b>
              )}
            </div>
            <div className="tch-questions__stem">
              <MathText text={q.stem} />
            </div>
            {q.media && <QuestionFigure media={q.media} />}
            <ul className="tch-questions__options">
              {(q.options ?? []).map((o, at) => {
                const right = o.id === q.correctOptionId;
                const popular = result?.topWrong?.optionId === o.id ? result.topWrong.count : 0;
                return (
                  <li key={o.id} data-right={right || undefined}>
                    <span>{"ABCD"[at]}</span>
                    <span>
                      <MathText text={o.text} />
                    </span>
                    {right && (
                      <em>
                        <Check size={14} weight="bold" aria-hidden /> Answer
                      </em>
                    )}
                    {popular > 0 && <em data-wrong>{popular} chose this</em>}
                  </li>
                );
              })}
            </ul>
            <details className="tch-questions__why">
              <summary>Explanation</summary>
              <p>
                <MathText text={q.explanation} />
              </p>
            </details>
          </li>
        );
      })}
    </ol>
  );
}
