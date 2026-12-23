"use client";

import { useState, useTransition } from "react";
import { ArrowRight, Lightbulb, LockSimple } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { CalculatorButton } from "@/features/calculator/components/calculator-button";
import type { PublicStage } from "@/lib/domain/challenges/public";
import type { StageView } from "@/lib/server/challenges/view";
import { openHint, submitStage } from "../server/challenge-actions";
import { draftReady, emptyDraft, StageInput, type Draft } from "./stage-inputs";
import { StageResult } from "./stage-result";

export const HINT_XP = 4;

interface Props {
  challengeId: string;
  stage: PublicStage;
  index: number;
  view: StageView | null;
  state: "locked" | "current" | "done";
  onSettled: (view: StageView) => void;
}

/** One stage on the rail: locked, being worked on (answer, hints, a second try), or settled with its solution. */
export function StageCard({ challengeId, stage, index, view, state, onSettled }: Props) {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(stage, view));
  const [hints, setHints] = useState<string[]>(view?.hints ?? []);
  const [retry, setRetry] = useState<string | null>(view && !view.record.settled && view.record.tries > 0 ? (view.record.message ?? null) : null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const headingId = `chl-stage-${stage.id}`;

  const askHint = () =>
    start(async () => {
      const result = await openHint(challengeId, stage.id);
      if (!result.ok) return setError(result.message);
      setError(null);
      setHints(result.hints);
    });

  const submit = () =>
    start(async () => {
      const result = await submitStage(challengeId, stage.id, draft);
      if (!result.ok) return setError(result.message);
      setError(null);
      if (result.view.record.settled) {
        onSettled(result.view);
        // The answer controls are gone: keep a keyboard user's place on the verdict, which reads out the result.
        requestAnimationFrame(() => document.getElementById(`chl-verdict-${stage.id}`)?.focus({ preventScroll: true }));
      }
      else setRetry(result.view.record.message ?? "Not quite. You have one more try.");
    });

  return (
    <section className="chl-stage" data-state={state} aria-labelledby={headingId}>
      <span className="chl-stage__num num" aria-hidden>
        {state === "locked" ? <LockSimple size={15} weight="bold" /> : index + 1}
      </span>
      <div className="chl-stage__body">
        <header className="chl-stage__head">
          <h3 id={headingId}>
            <span className="sr-only">Stage {index + 1}: </span>
            {stage.title}
          </h3>
          <span className="chl-stage__marks num">
            {stage.outOf} {stage.outOf === 1 ? "mark" : "marks"}
          </span>
        </header>

        {state === "locked" ? (
          <p className="chl-stage__locked">{index === 0 ? "Opens when you start." : `Opens when stage ${index} is done.`}</p>
        ) : (
          <>
            <p className="chl-stage__prompt">
              <MathText text={stage.prompt} />
            </p>

            {state === "done" && view?.reveal ? (
              <StageResult stage={stage} record={view.record} reveal={view.reveal} />
            ) : (
              <>
                <StageInput stage={stage} draft={draft} disabled={pending} onChange={setDraft} />
                {stage.kind === "numeric" && (
                  <div className="qc-aids">
                    <CalculatorButton />
                  </div>
                )}

                {hints.length > 0 && (
                  <ol className="chl-hints" aria-label="Hints">
                    {hints.map((hint, i) => (
                      <li key={i}>
                        <Lightbulb size={18} weight="duotone" aria-hidden />
                        <span>
                          <MathText text={hint} />
                        </span>
                      </li>
                    ))}
                  </ol>
                )}

                {retry && (
                  <p className="chl-retry" role="status">
                    <MathText text={retry} />
                  </p>
                )}

                <div className="chl-stage__actions">
                  <button type="button" className="btn btn--primary" onClick={submit} disabled={pending || !draftReady(draft, stage)}>
                    {pending ? "Checking…" : retry ? "Check again" : "Check my answer"}
                    {!pending && <ArrowRight size={18} aria-hidden />}
                  </button>
                  {hints.length < stage.hintCount && (
                    <button type="button" className="btn btn--ghost chl-hint-btn" onClick={askHint} disabled={pending}>
                      <Lightbulb size={18} aria-hidden />
                      {hints.length === 0 ? "Show a hint" : "Another hint"}
                      <span className="chl-xp chl-hint-btn__cost">−{HINT_XP} XP</span>
                    </button>
                  )}
                </div>
                {error && (
                  <p className="banner banner--warning" role="alert">
                    {error}
                  </p>
                )}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}

/** A draft from the last answer the server kept, so a reload after a first wrong try shows what was typed. */
function draftFrom(stage: PublicStage, view: StageView | null): Draft {
  const answer = view?.record.answer;
  if (!answer || answer.kind !== stage.kind) return emptyDraft(stage);
  if (answer.kind === "numeric") return { kind: "numeric", value: String(answer.value), unit: answer.unit };
  return answer;
}
