import Link from "next/link";
import type { CSSProperties } from "react";
import { MathText } from "@/components/ui/math-text";
import { QuestionFigure } from "@/components/ui/question-figure";
import type { InlineMedia } from "@/lib/content/schema";

export interface ReviewItem {
  id: string;
  number: number;
  stem: string;
  media?: InlineMedia;
  yours: string | null;
  correctAnswer: string;
  correct: boolean;
  explanation: string;
  flagged: boolean;
}

interface Props {
  subjects: Array<{ name: string; accent: string; items: ReviewItem[] }>;
  showAll: boolean;
  reviewHref: string;
}

/** Every mistake with its explanation, grouped by subject. They are already queued for review in the daily set. */
export function ReviewQuestions({ subjects, showAll, reviewHref }: Props) {
  const missed = subjects.reduce((n, s) => n + s.items.filter((i) => !i.correct).length, 0);
  return (
    <section className="utme-section" aria-labelledby="questions-title">
      <div className="utme-section__head">
        <h2 id="questions-title">{showAll ? "Every question" : `${missed} to learn from`}</h2>
        <Link href={showAll ? reviewHref : `${reviewHref}?show=all`} className="btn btn--ghost btn--sm">
          {showAll ? "Show only mistakes" : "Show every question"}
        </Link>
      </div>
      {subjects.map((subject) => {
        const items = showAll ? subject.items : subject.items.filter((i) => !i.correct);
        if (items.length === 0) return null;
        return (
          <details className="card utme-review-group" key={subject.name} open style={{ "--s": subject.accent } as CSSProperties}>
            <summary>
              <span className="utme-chip__dot" aria-hidden="true" />
              {subject.name}
              <span className="utme-review-group__count num">{items.length}</span>
            </summary>
            <ol className="utme-review-list">
              {items.map((item) => (
                <li key={item.id} className="utme-review-item" data-correct={item.correct || undefined}>
                  <span className="utme-review-item__n num">{item.number}</span>
                  <div className="utme-review-item__body">
                    <div className="utme-review-item__stem">
                      <MathText text={item.stem} />
                    </div>
                    {item.media && <QuestionFigure media={item.media} />}
                    <dl className="utme-review-item__answers">
                      <div data-k={item.correct ? "right" : "wrong"}>
                        <dt>Your answer</dt>
                        <dd>{item.yours ? <MathText text={item.yours} /> : <em>Not answered</em>}</dd>
                      </div>
                      {!item.correct && (
                        <div data-k="right">
                          <dt>Correct answer</dt>
                          <dd>
                            <MathText text={item.correctAnswer} />
                          </dd>
                        </div>
                      )}
                    </dl>
                    <p className="utme-review-item__why">
                      <MathText text={item.explanation} />
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </details>
        );
      })}
    </section>
  );
}
