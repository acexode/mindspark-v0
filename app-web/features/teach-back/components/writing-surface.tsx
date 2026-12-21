"use client";

import { useId, useState, type FormEvent } from "react";
import { Microphone, PaperPlaneRight } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import { wordCount } from "@/lib/domain/teach-back/text";

interface WritingSurfaceProps {
  label: string;
  placeholder: string;
  submitLabel: string;
  pendingLabel: string;
  minWords: number;
  maxChars: number;
  /** Maths lessons get a live preview of anything written between $ signs. */
  maths: boolean;
  pending: boolean;
  error: string | null;
  onSubmit: (text: string) => void;
  /** The big surface for the first explanation; compact for the follow-up. */
  size?: "lg" | "sm";
  autoFocus?: boolean;
}

export function WritingSurface({ label, placeholder, submitLabel, pendingLabel, minWords, maxChars, maths, pending, error, onSubmit, size = "lg", autoFocus }: WritingSurfaceProps) {
  const [text, setText] = useState("");
  const id = useId();
  const words = wordCount(text);
  const ready = words >= minWords && !pending;
  const showPreview = maths && text.includes("$");

  function submit(event?: FormEvent) {
    event?.preventDefault();
    if (ready) onSubmit(text);
  }

  return (
    <form className={`tb-write tb-write--${size}`} onSubmit={submit} aria-busy={pending}>
      <label className="sr-only" htmlFor={`${id}-text`}>
        {label}
      </label>
      <textarea
        id={`${id}-text`}
        className="tb-write__area"
        value={text}
        placeholder={placeholder}
        maxLength={maxChars}
        rows={size === "lg" ? 9 : 3}
        disabled={pending}
        autoFocus={autoFocus}
        spellCheck
        aria-describedby={`${id}-hint${error ? ` ${id}-error` : ""}`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) submit();
        }}
      />

      {showPreview && (
        <div className="tb-write__preview" aria-label="Maths preview">
          <span className="tb-write__preview-label">Preview</span>
          <div>
            <MathText text={text} />
          </div>
        </div>
      )}

      <div className="tb-write__bar">
        <p className="tb-write__hint" id={`${id}-hint`}>
          <Microphone size={16} aria-hidden />
          <span>
            Rather say it? Tap the microphone on your phone&apos;s keyboard and speak.
            {maths && size === "lg" && <> Put maths between $ signs, like $x^2 + 3x$, to see it written properly.</>}
          </span>
        </p>
        <div className="tb-write__actions">
          <span className="tb-write__count" aria-live="polite">
            {words < minWords ? `${minWords - words} more word${minWords - words === 1 ? "" : "s"} to go` : `${words} words`}
          </span>
          <button type="submit" className="btn btn--primary" disabled={!ready}>
            {pending ? pendingLabel : submitLabel}
            {!pending && <PaperPlaneRight size={18} weight="bold" aria-hidden />}
          </button>
        </div>
      </div>
      {error && (
        <p className="tb-write__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
