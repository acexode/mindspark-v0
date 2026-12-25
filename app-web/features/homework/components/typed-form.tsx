"use client";

import { useId, useRef, useState } from "react";
import { ArrowRight, Function as FunctionIcon, X } from "@phosphor-icons/react";
import { useCurriculum } from "@/components/layout/curriculum-context";
import { MathText } from "@/components/ui/math-text";
import { MathInput, type MathInputHandle } from "@/features/maths-workspace/components/math-input";
import { MAX_TYPED_CHARS } from "@/lib/domain/homework/types";
import { useStartHomework } from "./homework-composer";
import { StartError } from "./start-error";

/**
 * Typing is always available, with no model. Maths can be typed as text ("2x + 3 = 13") or built with the maths
 * keyboard (MathLive, loaded only when opened) and dropped into the text between $ signs; a preview shows how it reads.
 */
export function TypedForm() {
  const id = useId();
  const igcse = useCurriculum() === "igcse";
  const area = useRef<HTMLTextAreaElement>(null);
  const maths = useRef<MathInputHandle>(null);
  const [text, setText] = useState("");
  const [mathsOpen, setMathsOpen] = useState(false);
  const [latex, setLatex] = useState("");
  const { start, busy, error } = useStartHomework();
  const hasMaths = /\$[^$]+\$/.test(text);

  function insertMaths() {
    const value = latex.trim();
    if (!value) return;
    const el = area.current;
    const at = el?.selectionStart ?? text.length;
    const before = text.slice(0, at);
    const piece = `${before && !/\s$/.test(before) ? " " : ""}$${value}$`;
    const next = `${before}${piece}${text.slice(at)}`;
    setText(next);
    maths.current?.setValue("");
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + piece.length, at + piece.length);
    });
  }

  return (
    <form
      className="hw-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim()) void start({ text });
      }}
    >
      <label className="hw-form__label" htmlFor={id}>
        Your question, or the whole sheet
      </label>
      <textarea
        id={id}
        ref={area}
        className="hw-form__area"
        rows={7}
        value={text}
        maxLength={MAX_TYPED_CHARS}
        onChange={(e) => setText(e.target.value)}
        placeholder={`1. Solve the simultaneous equations 2x + y = 7 and x − y = −1.\n2. A trader sold a radio for ${igcse ? "$120" : "₦12,000"} at a profit of 20%. Find the cost price.`}
      />
      {hasMaths && (
        <div className="hw-form__preview" aria-label="How your maths reads">
          <span className="hw-form__preview-label">Preview</span>
          <MathText text={text} />
        </div>
      )}

      {mathsOpen ? (
        <div className="hw-maths" role="group" aria-label="Maths keyboard">
          <MathInput ref={maths} label="Maths to add to your question" placeholder="2x + y = 7" onChange={setLatex} onSubmit={insertMaths} />
          <button type="button" className="btn btn--secondary" onClick={insertMaths} disabled={!latex.trim()}>
            Add to question
          </button>
          <button type="button" className="btn btn--ghost btn--icon" onClick={() => setMathsOpen(false)} aria-label="Close the maths keyboard">
            <X size={18} aria-hidden />
          </button>
        </div>
      ) : null}

      <div className="hw-form__bar">
        {!mathsOpen && (
          <button type="button" className="btn btn--ghost btn--sm hw-form__maths" onClick={() => setMathsOpen(true)}>
            <FunctionIcon size={18} aria-hidden /> Add maths
          </button>
        )}
        <span className="hw-form__hint">Number them if there are several. You&apos;ll check what was read next.</span>
        <button type="submit" className="btn btn--primary" disabled={busy || text.trim().length < 4}>
          {busy ? "Reading…" : "Read my questions"}
          {!busy && <ArrowRight size={18} aria-hidden />}
        </button>
      </div>
      <StartError error={error} />
    </form>
  );
}
