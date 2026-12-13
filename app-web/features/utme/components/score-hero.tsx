import type { CSSProperties } from "react";
import type { PromiseStatus } from "@/lib/domain/utme/promise";
import type { Range } from "@/lib/domain/utme/types";
import { StartMockButton } from "./start-mock-button";

interface Props {
  total: Range | null;
  reason: string;
  targetTotal: number;
  promiseTotal: number;
  promise: PromiseStatus;
  daysToExam: number;
  examDate: string;
}

const PROMISE_TITLE: Record<PromiseStatus["state"], string> = {
  "not-started": "The 210+ promise",
  building: "Building toward 210+",
  "on-track": "On track for 210+",
  "at-risk": "Not on track yet",
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

/** The predicted score on a 0–400 scale against the 220 target. Before a diagnostic it asks for one instead. */
export function ScoreHero({ total, reason, targetTotal, promiseTotal, promise, daysToExam, examDate }: Props) {
  const countdown = (
    <div className="utme-countdown">
      <b>{daysToExam}</b>
      <span>
        day{daysToExam === 1 ? "" : "s"} to the exam
        <br />
        {formatDate(examDate)}
      </span>
    </div>
  );

  if (!total) {
    return (
      <section className="utme-hero" aria-labelledby="hero-title">
        <div className="utme-hero__top">
          <div className="utme-hero__empty">
            <span className="utme-hero__label">Step 1 of your plan</span>
            <h2 id="hero-title">Find out where your 220 will come from.</h2>
            <p>
              A 40-minute diagnostic, 15 questions per subject, shows which two subjects will carry your score and which two need only their
              common topics. Your plan starts from the result.
            </p>
          </div>
          {countdown}
        </div>
        <div>
          <StartMockButton kind="diagnostic" label="Start the diagnostic" size="lg" />
        </div>
      </section>
    );
  }

  const style = { "--low": total.low, "--high": total.high, "--mid": total.mid } as CSSProperties;
  return (
    <section className="utme-hero" aria-labelledby="hero-title">
      <div className="utme-hero__top">
        <div>
          <span className="utme-hero__label" id="hero-title">
            Predicted UTME score
          </span>
          <div className="utme-hero__score">
            <b>{total.mid}</b>
            <span>/ 400</span>
          </div>
          <p className="utme-hero__range">
            Likely between <strong className="num">{total.low}</strong> and <strong className="num">{total.high}</strong>
            <em> · target {targetTotal}</em>
          </p>
          <p className="utme-hero__reason">{reason}</p>
        </div>
        {countdown}
      </div>

      <div className="score-scale" style={style} role="img" aria-label={`Predicted ${total.low} to ${total.high} out of 400. Target ${targetTotal}.`}>
        <div className="score-scale__track">
          <span className="score-scale__band" />
          <span className="score-scale__mid" />
        </div>
        <span className="score-scale__mark score-scale__mark--soft" style={{ "--at": promiseTotal } as CSSProperties}>
          <span>{promiseTotal} promise</span>
        </span>
        <span className="score-scale__mark" style={{ "--at": targetTotal } as CSSProperties}>
          <span>Target {targetTotal}</span>
        </span>
        <div className="score-scale__ticks" aria-hidden="true">
          {[0, 100, 200, 300, 400].map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
      </div>

      <div className="utme-promise" data-state={promise.state}>
        <span className="utme-promise__dot" aria-hidden="true" />
        <div>
          <b>{PROMISE_TITLE[promise.state]}</b>
          <p>{promise.message}</p>
        </div>
      </div>
    </section>
  );
}
