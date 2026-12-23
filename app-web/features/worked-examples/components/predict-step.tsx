"use client";

import { useId, useState } from "react";
import { Lightbulb } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { wordsLine } from "@/lib/domain/worked-examples/words-line";
import type { PublicStep } from "@/lib/content/examples-schema";

type PredictSpec = Extract<PublicStep, { kind: "predict" }>;

interface PredictStepProps {
  number: number;
  spec: PredictSpec;
  pending: boolean;
  error: string | null;
  onPick: (optionId: string) => void;
}

/**
 * The pause before a key step: four candidate lines, one of them right. A radio group, so arrow keys move
 * between options and Enter or the button sends the pick. Which option is right is not known here.
 */
export function PredictStep({ number, spec, pending, error, onPick }: PredictStepProps) {
  const [picked, setPicked] = useState<string | null>(null);
  const name = useId();
  const promptId = `${name}-prompt`;

  return (
    <form
      className="we-predict"
      aria-labelledby={promptId}
      onSubmit={(event) => {
        event.preventDefault();
        if (picked && !pending) onPick(picked);
      }}
    >
      <fieldset className="we-predict__set" disabled={pending}>
        <legend className="we-predict__legend" id={promptId}>
          <span className="we-predict__eyebrow">
            <Lightbulb size={16} weight="duotone" aria-hidden /> Your turn · step {number}
          </span>
          <span className="we-predict__prompt">
            <MathText text={spec.prompt} />
          </span>
        </legend>
        <div className="we-predict__options">
          {spec.options.map((option) => (
            <label key={option.id} className={`we-option ${picked === option.id ? "is-picked" : ""}`}>
              <input
                type="radio"
                name={name}
                value={option.id}
                checked={picked === option.id}
                onChange={() => setPicked(option.id)}
              />
              <span className="we-option__key" aria-hidden>
                {option.id.toUpperCase()}
              </span>
              <span className="we-option__math">
                {wordsLine(option.math) ?? <MathText text={`$${option.math}$`} />}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="we-predict__bar">
        <p className="we-predict__hint">Pick the line you think comes next. The step is shown either way.</p>
        <button type="submit" className="btn btn--primary" disabled={!picked || pending}>
          {pending ? "Checking…" : "Check my pick"}
        </button>
      </div>
      {error && (
        <p className="we-predict__error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
