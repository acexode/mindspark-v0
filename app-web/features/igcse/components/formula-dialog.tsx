"use client";

import { useRef } from "react";
import { MathText } from "@/components/ui/math-text";

export interface PaperHelp {
  rules: string[];
  formulas: Array<{ name: string; latex: string }>;
}

/** The list of formulas printed inside the real papers, and the rules on their front page. */
export function FormulaDialog({ rules, formulas, className = "btn btn--secondary btn--block" }: PaperHelp & { className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>
        List of formulas
      </button>
      <dialog ref={dialog} className="exam-dialog ig-formulas" aria-labelledby="ig-formulas-title">
        {/* Takes the focus on opening, so a long list starts at its top. */}
        <h2 id="ig-formulas-title" tabIndex={-1}>List of formulas</h2>
        <p>These are printed in the real papers, so you don&apos;t need to learn them.</p>
        <FormulaList formulas={formulas} />
        <h3>Rules of the paper</h3>
        <ul>
          {rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--primary" onClick={() => dialog.current?.close()}>
            Back to the question
          </button>
        </div>
      </dialog>
    </>
  );
}

export function FormulaList({ formulas }: Pick<PaperHelp, "formulas">) {
  return (
    <dl className="ig-formula-list">
      {formulas.map((f) => (
        <div key={f.name}>
          <dt>
            <MathText text={f.name} />
          </dt>
          <dd>
            <MathText text={`$${f.latex}$`} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
