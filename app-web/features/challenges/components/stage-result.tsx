"use client";

import { Check, CheckCircle, Circle, MinusCircle, WarningCircle, X } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PublicStage, StageReveal } from "@/lib/domain/challenges/public";
import type { StageRecord } from "@/lib/domain/challenges/types";
import { formatQuantity, isUnitId } from "@/lib/domain/challenges/units";

/** A settled stage: the verdict and marks, what the student gave against the answer, and the worked solution. */
export function StageResult({ stage, record, reveal }: { stage: PublicStage; record: StageRecord; reveal: StageReveal }) {
  const tone = record.ok ? "ok" : record.earned > 0 ? "part" : "miss";
  const Icon = tone === "ok" ? CheckCircle : tone === "part" ? MinusCircle : WarningCircle;
  return (
    <div className="chl-result" data-tone={tone}>
      <p className="chl-verdict" role="status" id={`chl-verdict-${stage.id}`} tabIndex={-1}>
        <Icon size={20} weight="fill" aria-hidden />
        <span>{record.message ?? (record.ok ? "Right." : "Not this time.")}</span>
        <span className="chl-verdict__marks num">
          {fmt(record.earned)} of {stage.outOf} {stage.outOf === 1 ? "mark" : "marks"}
        </span>
      </p>
      <RevealBody stage={stage} record={record} reveal={reveal} />
      <div className="chl-solution">
        <h4>Worked solution</h4>
        <p>
          <MathText text={reveal.solution} />
        </p>
      </div>
    </div>
  );
}

function RevealBody({ stage, record, reveal }: { stage: PublicStage; record: StageRecord; reveal: StageReveal }) {
  const answer = record.answer;
  if (reveal.kind === "numeric" && stage.kind === "numeric") {
    const given = answer?.kind === "numeric" && isUnitId(answer.unit) ? formatQuantity(answer.value, answer.unit, stage.noun ?? undefined) : null;
    return (
      <dl className="chl-compare">
        {given && (
          <div>
            <dt>You gave</dt>
            <dd className="num">{given}</dd>
          </div>
        )}
        <div>
          <dt>Answer</dt>
          <dd className="num">{reveal.answer}</dd>
        </div>
      </dl>
    );
  }
  if (reveal.kind === "mcq" && stage.kind === "mcq") {
    const chosen = answer?.kind === "mcq" ? answer.optionId : "";
    return (
      <ul className="chl-marked">
        {stage.options.map((o) => {
          const right = o.id === reveal.correctOptionId;
          const mine = o.id === chosen;
          return (
            <li key={o.id} data-right={right || undefined} data-wrong={(mine && !right) || undefined}>
              {right ? <Check size={16} weight="bold" aria-label="Right answer" /> : mine ? <X size={16} weight="bold" aria-label="Your answer" /> : <Circle size={16} aria-hidden />}
              <span>
                <MathText text={o.text} />
                {mine && <small> Your answer</small>}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }
  if (reveal.kind === "order" && stage.kind === "order") {
    const mine = answer?.kind === "order" ? answer.order : [];
    return (
      <ol className="chl-marked chl-marked--order">
        {reveal.correct.map((id, i) => {
          const item = stage.items.find((x) => x.id === id);
          const yours = mine.indexOf(id);
          return (
            <li key={id} data-right={yours === i || undefined}>
              <span className="chl-order__num num" aria-hidden>
                {i + 1}
              </span>
              <span>
                <MathText text={item?.text ?? ""} />
                {yours !== i && yours >= 0 && <small> You had it at {yours + 1}</small>}
              </span>
            </li>
          );
        })}
      </ol>
    );
  }
  if (reveal.kind === "short") {
    return (
      <div className="chl-points">
        <p className="chl-points__label">Quick check against the guide points</p>
        <ul className="chl-marked">
          {reveal.points.map((p) => (
            <li key={p.id} data-right={p.covered || undefined}>
              {p.covered ? <Check size={16} weight="bold" aria-label="Found" /> : <Circle size={16} aria-label="Not found" />}
              <span>
                <MathText text={p.text} />
                {p.evidence && <small> “{p.evidence}”</small>}
              </span>
            </li>
          ))}
        </ul>
        <details className="chl-model">
          <summary>A model answer</summary>
          <p>
            <MathText text={reveal.modelAnswer} />
          </p>
        </details>
      </div>
    );
  }
  if (reveal.kind === "choice" && stage.kind === "choice") {
    const chosen = answer?.kind === "choice" ? answer : null;
    const max = Math.max(...reveal.options.map((o) => o.score));
    return (
      <div className="chl-rubric">
        <ul className="chl-rubric__options">
          {stage.options.map((o) => {
            const r = reveal.options.find((x) => x.id === o.id);
            const mine = chosen?.optionId === o.id;
            return (
              <li key={o.id} data-mine={mine || undefined} data-score={r?.score === max ? "top" : r?.score === 0 ? "zero" : "mid"}>
                <span className="chl-rubric__head">
                  <span className="chl-option__letter" aria-hidden>
                    {o.id.toUpperCase()}
                  </span>
                  <MathText text={o.text} />
                  <span className="chl-rubric__score num">
                    {r?.score ?? 0} of {max}
                  </span>
                </span>
                {r && (
                  <span className="chl-rubric__why">
                    {mine && <strong>Your choice. </strong>}
                    <MathText text={r.feedback} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {chosen && (
          <ul className="chl-marked">
            {stage.reasons
              .filter((r) => chosen.reasonIds.includes(r.id))
              .map((r) => {
                const backs = reveal.reasons.find((x) => x.id === r.id)?.supports.includes(chosen.optionId) ?? false;
                return (
                  <li key={r.id} data-right={backs || undefined} data-wrong={!backs || undefined}>
                    {backs ? <Check size={16} weight="bold" aria-label="Backs your choice" /> : <X size={16} weight="bold" aria-label="Does not back your choice" />}
                    <span>
                      <MathText text={r.text} />
                      <small>{backs ? " Backs your choice" : " Does not back your choice"}</small>
                    </span>
                  </li>
                );
              })}
          </ul>
        )}
      </div>
    );
  }
  return null;
}

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
