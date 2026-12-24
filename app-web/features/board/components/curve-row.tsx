"use client";

import { latexToSpeech } from "@/lib/domain/read-aloud/latex";
import { Eye, EyeSlash, Trash } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { CurveReading } from "@/lib/domain/board/graphs/read";
import { asWritten, graphWords } from "@/lib/domain/board/graphs/words";
import { INKS, type Curve } from "@/lib/domain/board/types";
import { graphFor } from "../engine/graphs";

interface Props {
  curve: Curve;
  reading: CurveReading | undefined;
  degrees: boolean;
  onChange(next: Curve | null, said: string): void;
}

/** One graph in the list: its colour, what was typed, what it is in words, and hide or remove. */
export function CurveRow({ curve: c, reading, degrees, onChange }: Props) {
  const graph = reading?.ok ? graphFor(reading.curve, degrees) : null;
  const words = graph ? graphWords(graph) : null;
  return (
    <li className="bd-curve" data-ink={c.ink} data-hidden={c.hidden || undefined}>
      <button type="button" className="bd-curve__ink" aria-label={`Change the colour of ${latexToSpeech(c.latex)}`} onClick={() => onChange({ ...c, ink: INKS[(INKS.indexOf(c.ink) + 1) % INKS.length]! }, "Colour changed.")} />
      <span className="bd-curve__text">
        <MathText text={`$${asWritten(c.latex)}$`} />
        {reading && !reading.ok && <small data-bad>{reading.message}</small>}
        {words && <small>{words}</small>}
      </span>
      <button type="button" aria-label={c.hidden ? "Show this graph" : "Hide this graph"} onClick={() => onChange({ id: c.id, latex: c.latex, ink: c.ink, ...(c.hidden ? {} : { hidden: true as const }) }, c.hidden ? "Shown." : "Hidden.")}>
        {c.hidden ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
      </button>
      <button type="button" aria-label="Remove this graph" onClick={() => onChange(null, "Graph removed.")}>
        <Trash size={18} aria-hidden />
      </button>
    </li>
  );
}
