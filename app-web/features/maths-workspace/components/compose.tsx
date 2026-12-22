"use client";

import type { RefObject } from "react";
import { ArrowBendDownLeft, Keyboard } from "@phosphor-icons/react";
import { MathInput, type MathInputHandle } from "./math-input";

/** Quick keys for what is fiddly to type; the maths keyboard has the rest. */
const INSERTS: Array<{ label: string; latex: string; name: string }> = [
  { label: "or", latex: "\\text{ or }", name: "Insert or, between two answers" },
  { label: "±", latex: "\\pm", name: "Insert plus or minus" },
  { label: "√", latex: "\\sqrt{#0}", name: "Insert a square root" },
  { label: "a/b", latex: "\\frac{#0}{#?}", name: "Insert a fraction" },
  { label: "x²", latex: "#@^{2}", name: "Square" },
];

interface ComposeProps {
  input: RefObject<MathInputHandle | null>;
  /** How many lines there are, and which one is being edited (null: writing a new one). */
  count: number;
  editing: number | null;
  draft: string;
  checking: boolean;
  onDraft(latex: string): void;
  onAdd(): void;
  onCancelEdit(): void;
}

/** Where the next line (or an edited one) is written, with the quick keys under it. */
export function Compose({ input, count, editing, draft, checking, onDraft, onAdd, onCancelEdit }: ComposeProps) {
  return (
    <div className={`mw-compose${editing !== null ? " is-editing" : ""}`}>
      <div className="mw-compose__row">
        <span className="mw-line__num" aria-hidden>
          {editing === null ? count + 1 : editing + 1}
        </span>
        <MathInput ref={input} label={editing === null ? `Line ${count + 1} of your working` : `Edit line ${editing + 1}`} onChange={onDraft} onSubmit={onAdd} />
        <button type="button" className="btn btn--primary mw-compose__add" onClick={onAdd} disabled={!draft.trim() || checking}>
          <ArrowBendDownLeft size={18} aria-hidden />
          <span>{editing === null ? "Add line" : "Update"}</span>
        </button>
      </div>
      <div className="mw-compose__keys" role="group" aria-label="Quick keys">
        {INSERTS.map((key) => (
          <button key={key.label} type="button" className="mw-key" onClick={() => input.current?.typeLatex(key.latex)} aria-label={key.name}>
            {key.label}
          </button>
        ))}
        <button type="button" className="mw-key mw-key--wide" onClick={() => input.current?.showKeyboard()}>
          <Keyboard size={16} aria-hidden /> Keyboard
        </button>
        {editing !== null && (
          <button type="button" className="mw-key mw-key--wide" onClick={onCancelEdit}>
            Cancel edit
          </button>
        )}
      </div>
    </div>
  );
}
