"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { copyText, degreesMinutes, exactParts, mixedNumber, show, type Rounding } from "@/lib/domain/calculator/format";
import type { Answer } from "@/lib/domain/calculator/types";
import { Figure } from "./figure";
import { copyText as toClipboard } from "@/lib/utils/copy-text";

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

/** The answer in figures, large. Fainter while the sum is still being typed. */
export function BigAnswer({ answer, rounding, final }: { answer: Answer | null; rounding: Rounding; final: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!answer) return <span className="cal-big" data-final={false} />;
  const shown = show(answer.value, rounding);
  const copy = () =>
    void toClipboard(copyText(shown)).then((done) => {
      if (!done) return;
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  const length = shown.text.length + (shown.exp === null ? 0 : 5);
  return (
    <span className="cal-big" data-final={final} data-long={length > 18 ? 2 : length > 11 ? 1 : undefined}>
      {final && (
        <button type="button" className="cal-icon" onClick={copy} aria-label={copied ? "Copied" : "Copy the answer"} title="Copy the answer">
          {copied ? <Check size={16} weight="bold" aria-hidden /> : <Copy size={16} aria-hidden />}
        </button>
      )}
      {shown.rounded && <span className="cal-big__sign">≈</span>}
      <Figure value={answer.value} rounding={rounding} after={answer.angle ? "°" : ""} />
    </span>
  );
}
