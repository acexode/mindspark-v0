"use client";

import { Check, Sparkle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { AiMarking } from "@/lib/domain/ssce/ai-marking";

interface Props {
  guide: string[];
  awarded: ReadonlySet<number>;
  onToggle: (index: number) => void;
  ai: AiMarking | null;
  locked: boolean;
}

/** The marking guide as a checklist: one mark per point, ticked by the student (or pre-ticked by the AI suggestion). */
export function MarkingGuide({ guide, awarded, onToggle, ai, locked }: Props) {
  return (
    <ol className="mark-guide" aria-label="Marking guide">
      {guide.map((point, i) => {
        const on = awarded.has(i);
        const suggestion = ai?.points[i];
        return (
          <li key={i} className="mark-guide__point" data-on={on || undefined}>
            <label>
              <input type="checkbox" checked={on} disabled={locked} onChange={() => onToggle(i)} />
              <span className="mark-guide__box" aria-hidden="true">
                <Check size={14} weight="bold" />
              </span>
              <span className="mark-guide__text">
                <MathText text={point} />
                {suggestion && (
                  <span className="mark-guide__ai" data-met={suggestion.met || undefined}>
                    <Sparkle size={12} weight="fill" aria-hidden="true" />
                    {suggestion.met ? "AI: earned" : "AI: not found"}
                    {suggestion.reason ? ` · ${suggestion.reason}` : ""}
                  </span>
                )}
              </span>
              <span className="mark-guide__mark num">1</span>
            </label>
          </li>
        );
      })}
    </ol>
  );
}
