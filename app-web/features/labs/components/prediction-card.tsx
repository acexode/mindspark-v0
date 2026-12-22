"use client";

import { useState } from "react";
import { CheckCircle, Lightbulb, XCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PublicLab } from "@/lib/content/lab-schema";
import type { PredictionReveal } from "@/lib/domain/labs/types";

interface Props {
  prediction: PublicLab["prediction"];
  made: PredictionReveal | null;
  /** The readings are in: show whether the prediction held, and why. */
  showOutcome: boolean;
  /** An observation practical: its tests, not readings, bear the prediction out. */
  observation?: boolean;
  pending: boolean;
  onPredict: (optionId: string) => void;
}

/** Predict before measuring. The pick is locked in; whether it held is shown only once the readings are in. */
export function PredictionCard({ prediction, made, showOutcome, observation, pending, onPredict }: Props) {
  const [choice, setChoice] = useState<string | null>(null);
  const chosen = made?.optionId ?? choice;

  if (made && !showOutcome) {
    const text = prediction.options.find((o) => o.id === made.optionId)?.text ?? "";
    return (
      <div className="lab-predicted">
        <Lightbulb size={20} weight="fill" aria-hidden />
        <p>
          <span className="lab-predicted__label">Your prediction</span>
          <MathText text={text} />
          <span className="lab-predicted__note">Keep it in mind. You will see whether it held once your {observation ? "notebook is" : "readings are"} in.</span>
        </p>
      </div>
    );
  }

  return (
    <div className="lab-predict">
      <p className="lab-predict__prompt">
        <MathText text={prediction.prompt} />
      </p>
      <fieldset className="lab-options" disabled={Boolean(made) || pending}>
        <legend className="sr-only">Your prediction</legend>
        {prediction.options.map((o) => {
          const right = showOutcome && made?.correctOptionId === o.id;
          const wrong = showOutcome && made?.optionId === o.id && !made.correct;
          return (
            <label key={o.id} className="lab-option" data-chosen={chosen === o.id || undefined} data-right={right || undefined} data-wrong={wrong || undefined}>
              <input type="radio" name="prediction" value={o.id} checked={chosen === o.id} onChange={() => setChoice(o.id)} />
              <span className="lab-option__letter" aria-hidden>{o.id.toUpperCase()}</span>
              <span><MathText text={o.text} /></span>
            </label>
          );
        })}
      </fieldset>
      {made && showOutcome ? (
        <p className={`lab-verdict ${made.correct ? "is-ok" : "is-missed"}`}>
          {made.correct ? <CheckCircle size={18} weight="fill" aria-hidden /> : <XCircle size={18} weight="fill" aria-hidden />}
          <span>
            <strong>{made.correct ? "Your prediction held. " : observation ? "It works another way. " : "Your readings tell a different story. "}</strong>
            <MathText text={made.explanation} />
          </span>
        </p>
      ) : (
        <div className="lab-predict__actions">
          <button type="button" className="btn btn--primary" disabled={!choice || pending} onClick={() => choice && onPredict(choice)}>
            {pending ? "Saving…" : "Lock in my prediction"}
          </button>
          <span className="lab-table__note">Predictions are not marked. Being wrong first is part of how a practical teaches.</span>
        </div>
      )}
    </div>
  );
}
