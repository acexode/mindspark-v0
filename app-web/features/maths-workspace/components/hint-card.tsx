"use client";

import { Lightbulb, Sparkle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { WorkspaceHint } from "@/lib/domain/maths-workspace/hints";

/** The hint side of the workspace: ask for one nudge, and see which kind it was (the tutor's, or a quick hint). */
interface HintCardProps {
  hint: WorkspaceHint | null;
  pending: boolean;
  disabled: boolean;
  hasWrongLine: boolean;
  onAsk(): void;
}

export function HintCard({ hint, pending, disabled, hasWrongLine, onAsk }: HintCardProps) {
  return (
    <section className="mw-card mw-hint" aria-labelledby="mw-hint-title">
      <div className="mw-card__head">
        <h2 id="mw-hint-title" className="mw-card__title">
          <Lightbulb size={18} weight="duotone" aria-hidden /> Hints
        </h2>
        <button type="button" className="btn btn--secondary btn--sm" onClick={onAsk} disabled={pending || disabled}>
          {pending ? "Thinking…" : hasWrongLine ? "Hint for this line" : "I'm stuck"}
        </button>
      </div>
      <div aria-live="polite">
        {hint ? (
          <div className="mw-hint__body">
            <span className={`mw-hint__kind${hint.source === "tutor" ? " is-tutor" : ""}`}>
              {hint.source === "tutor" ? (
                <>
                  <Sparkle size={12} weight="fill" aria-hidden /> Tutor hint
                </>
              ) : (
                "Quick hint"
              )}
            </span>
            <p className="mw-hint__text">
              <MathText text={hint.text} />
            </p>
            {hint.misconception && (
              <div className="mw-hint__mc">
                <p className="mw-hint__mc-name">{hint.misconception.name}</p>
                <p className="mw-hint__mc-text">
                  <MathText text={hint.misconception.explanation} />
                </p>
              </div>
            )}
            {hint.notice && <p className="mw-hint__notice">{hint.notice}</p>}
          </div>
        ) : (
          <p className="mw-hint__empty">
            One nudge at a time, never the answer. A hint about the line that went wrong, or about what to do next.
          </p>
        )}
      </div>
    </section>
  );
}
