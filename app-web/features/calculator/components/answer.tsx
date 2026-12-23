"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { copyText, degreesMinutes, exactParts, mixedNumber, show, type Rounding } from "@/lib/domain/calculator/format";
import type { Answer } from "@/lib/domain/calculator/types";

const Fraction = ({ top, bottom }: { top: string; bottom: string }) => (
  <span className="cal-frac">
    <span>{top}</span>
    <span>{bottom}</span>
  </span>
);

/** The exact form beside the decimal: √3/2, 7/12, 2π/3, or an angle in degrees and minutes. */
export function ExactAnswer({ answer }: { answer: Pick<Answer, "value" | "angle"> }) {
  if (answer.angle) {
    const text = degreesMinutes(answer.value.n);
    return text ? <span className="cal-exact">{text}</span> : null;
  }
  const parts = exactParts(answer.value.x);
  if (!parts) return null;
  const mixed = mixedNumber(answer.value.x);
  return (
    <span className="cal-exact">
      {parts.map((p, i) => (
        <span key={i} className="cal-exact__part">
          {(i > 0 || p.sign === "−") && <span>{p.sign}</span>}
          {p.bottom ? <Fraction top={p.top} bottom={p.bottom} /> : <span>{p.top}</span>}
        </span>
      ))}
      {mixed && (
        <span className="cal-exact__part cal-exact__mixed">
          <span>or {mixed.whole}</span>
          <Fraction top={mixed.top} bottom={mixed.bottom} />
        </span>
      )}
    </span>
  );
}

/** The answer in figures, large. Faint while the sum is still being typed. */
export function BigAnswer({ answer, rounding, final }: { answer: Answer | null; rounding: Rounding; final: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!answer) return <span className="cal-big" data-final={false} />;
  const shown = show(answer.value, rounding);
  const copy = () =>
    void navigator.clipboard?.writeText(copyText(shown)).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  return (
    <span className="cal-big" data-final={final} data-long={shown.text.length > 13 || undefined}>
      {final && (
        <button type="button" className="cal-icon" onClick={copy} aria-label={copied ? "Copied" : "Copy the answer"} title="Copy the answer">
          {copied ? <Check size={16} weight="bold" aria-hidden /> : <Copy size={16} aria-hidden />}
        </button>
      )}
      <span className="cal-big__sign">{shown.rounded ? "≈" : "="}</span>
      <span>
        {shown.text}
        {shown.exp !== null && (
          <span className="cal-big__exp">
            {" "}
            × 10<sup>{String(shown.exp).replace("-", "−")}</sup>
          </span>
        )}
        {answer.angle && "°"}
      </span>
    </span>
  );
}
