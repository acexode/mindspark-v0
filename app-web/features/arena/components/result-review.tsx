import Link from "next/link";
import type { Route } from "next";
import { ArrowRight, CheckCircle, Clock, XCircle } from "@phosphor-icons/react/dist/ssr";
import { MathText } from "@/components/ui/math-text";
import { MisconceptionNote } from "@/components/ui/misconception-note";
import { formatSeconds } from "@/lib/domain/arena/timing";
import type { ResultTurn } from "@/lib/server/arena/views";

/** The questions missed (or left), each with the right answer, why, and the lesson behind it. Shown only after the match. */
export function ResultReview({ turns }: { turns: ResultTurn[] }) {
  const missed = turns.filter((t) => !t.correct);
  if (missed.length === 0) {
    return (
      <div className="card arena-note arena-note--good">
        <CheckCircle size={22} weight="fill" aria-hidden="true" />
        <p>Every question right. Nothing to go over from this one.</p>
      </div>
    );
  }
  return (
    <ol className="arena-review">
      {missed.map((t) => (
        <li key={t.index} className="card arena-review__item">
          <div className="arena-review__head">
            <span className="arena-review__num num">Q{t.index + 1}</span>
            <span className="arena-review__verdict" data-tone={t.timedOut ? "time" : "wrong"}>
              {t.timedOut ? <Clock size={16} weight="fill" aria-hidden="true" /> : <XCircle size={16} weight="fill" aria-hidden="true" />}
              {t.missedBy ?? (t.timedOut ? "Time ran out" : t.ms === 0 ? "Answered in the reading time" : `Answered in ${formatSeconds(t.ms)}`)}
            </span>
          </div>
          <p className="arena-review__stem">
            <MathText text={t.stem} />
          </p>
          <dl className="arena-review__answers">
            {t.yourAnswer && (
              <div data-tone="wrong">
                <dt>Your answer</dt>
                <dd>
                  <MathText text={t.yourAnswer} />
                </dd>
              </div>
            )}
            <div data-tone="right">
              <dt>The answer</dt>
              <dd>
                <MathText text={t.rightAnswer} />
              </dd>
            </div>
          </dl>
          <p className="arena-review__why">
            <MathText text={t.explanation} />
          </p>
          {t.misconception && <MisconceptionNote note={t.misconception} />}
          {t.lessonHref && !t.misconception?.remedies.length && (
            <Link className="arena-review__lesson" href={t.lessonHref as Route}>
              Revisit {t.subtopicName}
              <ArrowRight size={14} weight="bold" aria-hidden="true" />
            </Link>
          )}
        </li>
      ))}
    </ol>
  );
}
