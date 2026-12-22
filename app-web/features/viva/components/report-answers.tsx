"use client";

import { Clock } from "@phosphor-icons/react";
import { RUBRIC, SCORE_WORDS } from "@/lib/domain/viva/report";
import type { RubricScore } from "@/lib/domain/viva/types";
import type { SessionView } from "@/lib/domain/viva/view";
import { Cite } from "./cite";
import { PanelMark } from "./panel-mark";
import { personOf, seatOf, type PanelPerson } from "./types";

const clock = (s: number | null) => (s === null ? "" : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`);

function Meter({ score, label }: { score: RubricScore; label: string }) {
  return (
    <span className="viva-meter" data-score={score} title={`${label}: ${SCORE_WORDS[score]}`}>
      <span className="viva-meter__label">{label}</span>
      <span className="viva-meter__pips" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={n <= score ? "is-on" : undefined} />
        ))}
      </span>
      <span className="sr-only">
        {score} of 4, {SCORE_WORDS[score]}
      </span>
    </span>
  );
}

/** Every question with the student's answer, the rubric and the panel's comment. */
export function ReportAnswers({ view, panel, strongest, weakest }: { view: SessionView; panel: PanelPerson[]; strongest: string | null; weakest: string | null }) {
  const feedback = new Map(view.report?.answers.map((a) => [a.turnId, a]) ?? []);
  return (
    <section className="viva-report__block viva-answers" aria-labelledby="viva-answers-title">
      <h2 id="viva-answers-title" className="viva-report__h2">
        Question by question
      </h2>
      <ol className="viva-answers__list">
        {view.turns.map((turn) => {
          const f = feedback.get(turn.id);
          const person = personOf(panel, turn.personaId);
          return (
            <li key={turn.id} className="viva-answer-row" data-mark={turn.id === strongest ? "strong" : turn.id === weakest ? "weak" : undefined}>
              <div className="viva-answer-row__head">
                <PanelMark id={turn.personaId} seat={seatOf(panel, turn.personaId)} size="sm" />
                <span className="viva-answer-row__who">
                  {turn.kind === "follow-up" ? "Follow-up" : `Q${turn.number}`} · {person.name}, {person.role.toLowerCase()}
                </span>
                {turn.seconds !== null && !turn.passed && (
                  <span className={`viva-answer-row__time${turn.overTime ? " is-over" : ""}`}>
                    <Clock size={13} aria-hidden /> {clock(turn.seconds)}
                    {turn.overTime ? " · over time" : ""}
                  </span>
                )}
              </div>
              <p className="viva-answer-row__q">{turn.question}</p>
              <Cite cite={turn.cite} compact />
              {turn.passed ? (
                <p className="viva-answer-row__passed">You passed on this one. It is worth preparing an answer.</p>
              ) : (
                <blockquote className="viva-answer-row__a">{turn.answer}</blockquote>
              )}
              {f && (
                <div className="viva-answer-row__feedback">
                  <div className="viva-answer-row__meters">
                    {RUBRIC.map(({ key, label }) => (
                      <Meter key={key} score={f.scores[key]} label={label} />
                    ))}
                  </div>
                  <p className="viva-answer-row__comment">{f.comment}</p>
                  <p className="viva-answer-row__better">
                    <strong>Make it stronger:</strong> {f.better}
                  </p>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
