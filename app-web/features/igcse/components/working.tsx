"use client";

import { MathText } from "@/components/ui/math-text";
import type { PaperStep } from "@/lib/content/paper-question-schema";
import type { MarkedPart } from "@/lib/server/igcse/marked";

interface Props {
  scheme: NonNullable<MarkedPart["scheme"]>;
  right: boolean;
  nearly: boolean;
  ticks: readonly number[];
  /** "(b)", or nothing for a question with one part. */
  name: string;
  onTick?: (line: number) => void;
}

function Step({ step }: { step: PaperStep }) {
  return (
    <>
      <span className="ig-step__code">
        {step.code}
        {step.marks}
      </span>
      <span className="ig-step__text">
        <MathText text={step.text} />
        {step.latex && (
          <span className="ig-step__maths">
            <MathText text={`$${step.latex}$`} />
          </span>
        )}
      </span>
    </>
  );
}

/** The working with its marks. After a wrong answer, the lines that can stand without it have a box to tick. */
export function Working({ scheme, right, nearly, ticks, name, onTick }: Props) {
  const { working, tickable } = scheme;
  const lines = (
    <ol className="ig-steps">
      {working.map((step, i) =>
        tickable.includes(i) ? (
          <li key={i}>
            <label className="ig-step" data-on={ticks.includes(i) || undefined}>
              <input type="checkbox" checked={ticks.includes(i)} disabled={!onTick} onChange={() => onTick?.(i)} />
              <Step step={step} />
            </label>
          </li>
        ) : (
          <li key={i} className="ig-step" data-fixed="">
            <span className="ig-step__gap" aria-hidden="true" />
            <Step step={step} />
          </li>
        ),
      )}
    </ol>
  );
  if (right || nearly) {
    return (
      <details className="ig-working" open={nearly}>
        <summary>See the working</summary>
        {lines}
      </details>
    );
  }
  const some = tickable.length > 0;
  return (
    <fieldset className="ig-working">
      <legend>
        Working{name && <span className="sr-only"> for part {name}</span>}
      </legend>
      {some && onTick && <p>Tick each line you have on your own page.{tickable.length < working.length ? " A line with no box needs the right answer." : ""}</p>}
      {lines}
    </fieldset>
  );
}
