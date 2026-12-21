"use client";

import { useEffect, useMemo, useReducer, useRef, useState, useTransition, type ReactNode } from "react";
import { ArrowCounterClockwise, CaretDown, SealCheck } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PublicWorkedExample } from "@/lib/content/examples-schema";
import { closingLine, phaseOf, START, summarise, walkReducer } from "@/lib/domain/worked-examples/walkthrough";
import { checkPredict, finishExample } from "../server/actions";
import { PredictStep } from "./predict-step";
import { StepItem } from "./step-item";

interface WalkthroughProps {
  example: PublicWorkedExample;
  /**
   * Where "Try it yourself" goes: the maths workspace, wired in at integration. Rendered first in the closing
   * area when present; the walkthrough works the same without it.
   */
  tryItYourself?: ReactNode;
  /** Calm next steps after the last line: the next example, back to the lesson, practice. */
  nextLinks?: ReactNode;
}

/** A worked example, one step at a time, pausing at its key steps for the student to predict the next line. */
export function Walkthrough({ example, tryItYourself, nextLinks }: WalkthroughProps) {
  const kinds = useMemo(() => example.steps.map((s) => s.kind), [example.steps]);
  const [state, dispatch] = useReducer(useMemo(() => walkReducer(kinds), [kinds]), START);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [check, setCheck] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const latestRef = useRef<HTMLLIElement>(null);
  const closingRef = useRef<HTMLHeadingElement>(null);
  const finishedFor = useRef<number | null>(null);
  const acted = useRef(false);
  const [walk, setWalk] = useState(0);

  const phase = phaseOf(state, kinds);
  const total = kinds.length;
  const summary = summarise(state, kinds);

  // Move focus to whatever just appeared, so keyboard and screen reader users stay with the walkthrough.
  useEffect(() => {
    if (!acted.current) return;
    if (phase.kind === "done") closingRef.current?.focus();
    else latestRef.current?.focus();
  }, [state.shown, phase.kind]);

  useEffect(() => {
    if (phase.kind !== "done" || finishedFor.current === walk) return;
    finishedFor.current = walk;
    void finishExample(example.id).then((result) => setCheck(result.ok ? result.check : null));
  }, [phase.kind, example.id, walk]);

  function reveal() {
    acted.current = true;
    setAnnouncement(`Step ${state.shown + 1} of ${total} shown.`);
    dispatch({ type: "reveal" });
  }

  function pick(step: number, optionId: string) {
    acted.current = true;
    setError(null);
    startTransition(async () => {
      const result = await checkPredict(example.id, step, optionId);
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setAnnouncement(result.outcome.correct ? `Right. Step ${step + 1} shown.` : `Not this time. Step ${step + 1} shown with the right line.`);
      dispatch({ type: "predicted", step, outcome: result.outcome });
    });
  }

  function restart() {
    acted.current = true;
    setWalk((n) => n + 1);
    setCheck(null);
    setError(null);
    setAnnouncement("Starting again from the problem.");
    dispatch({ type: "restart" });
  }

  const shownSteps = example.steps.slice(0, state.shown);

  return (
    <div className="we-walk" data-phase={phase.kind}>
      <div className="we-problem">
        <p className="we-problem__label">Problem</p>
        <p className="we-problem__text">
          <MathText text={example.problem} />
        </p>
      </div>

      <div className="we-progress" aria-hidden>
        {kinds.map((kind, i) => (
          <span key={i} className={`we-progress__dot ${i < state.shown ? "is-done" : ""} ${kind === "predict" ? "is-key" : ""}`} />
        ))}
        <span className="we-progress__text">
          {state.shown} of {total} steps
        </span>
      </div>

      {shownSteps.length > 0 && (
        <ol className="we-steps" aria-label="Steps so far">
          {shownSteps.map((step, i) => {
            const outcome = state.outcomes[i];
            const line = step.kind === "shown" ? step : outcome ? { math: outcome.math, why: outcome.why } : null;
            if (!line) return null;
            const latest = i === state.shown - 1;
            return (
              <StepItem
                key={i}
                ref={latest ? latestRef : undefined}
                number={i + 1}
                total={total}
                math={line.math}
                why={line.why}
                outcome={outcome}
                latest={latest}
              />
            );
          })}
        </ol>
      )}

      {phase.kind === "reveal" && (
        <div className="we-next-step">
          <button type="button" className="btn btn--primary we-reveal" onClick={reveal}>
            <CaretDown size={18} weight="bold" aria-hidden />
            {state.shown === 0 ? "Show the first step" : `Show step ${phase.step + 1}`}
          </button>
          {state.shown === 0 && <p className="we-next-step__hint">Before each step, try to say what you would do next. Then check.</p>}
        </div>
      )}

      {phase.kind === "predict" && (
        <PredictStep
          key={`${walk}-${phase.step}`}
          number={phase.step + 1}
          spec={example.steps[phase.step] as Extract<PublicWorkedExample["steps"][number], { kind: "predict" }>}
          pending={pending}
          error={error}
          onPick={(optionId) => pick(phase.step, optionId)}
        />
      )}

      {phase.kind === "done" && (
        <section className="we-close" aria-labelledby={`${example.id}-close`}>
          <h3 className="we-close__title" id={`${example.id}-close`} ref={closingRef} tabIndex={-1}>
            <SealCheck size={20} weight="duotone" aria-hidden /> Worked through
          </h3>
          <p className="we-close__line">{closingLine(summary)}</p>
          {check && (
            <div className="we-check">
              <p className="we-check__label">Check the answer</p>
              <p className="we-check__text">
                <MathText text={check} />
              </p>
            </div>
          )}
          <div className="we-close__actions">
            {tryItYourself}
            {nextLinks}
            <button type="button" className="btn btn--ghost" onClick={restart}>
              <ArrowCounterClockwise size={18} aria-hidden /> Go through it again
            </button>
          </div>
        </section>
      )}

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
