"use client";

import type { PublicPaperAnswer } from "@/lib/content/paper-question-schema";

interface Key {
  face: string;
  name: string;
  /** Typed at the cursor; what follows "|" goes after it. */
  put: string;
}

const ROOT: Key = { face: "√", name: "Square root", put: "√(|)" };
const FRACTION: Key = { face: "a/b", name: "Fraction line", put: "/" };
const POWER: Key = { face: "xⁿ", name: "Power", put: "^" };
const PI: Key = { face: "π", name: "Pi", put: "π" };
const MINUS: Key = { face: "−", name: "Minus", put: "-" };
const TIMES_TEN: Key = { face: "×10ⁿ", name: "Times ten to the power", put: "×10^" };
const DEGREE: Key = { face: "°", name: "Degrees", put: "°" };
const BRACKETS: Key = { face: "( )", name: "Brackets", put: "(|)" };

const KEYS: Partial<Record<PublicPaperAnswer["kind"], Key[]>> = {
  number: [MINUS, FRACTION, ROOT, POWER, PI, TIMES_TEN, DEGREE],
  numbers: [MINUS, FRACTION, ROOT, POWER, PI, DEGREE],
  expression: [FRACTION, POWER, { face: "x²", name: "Squared", put: "²" }, ROOT, BRACKETS, MINUS, PI],
  inequality: [
    { face: "<", name: "Less than", put: " < " },
    { face: "≤", name: "Less than or equal to", put: " ≤ " },
    { face: ">", name: "Greater than", put: " > " },
    { face: "≥", name: "Greater than or equal to", put: " ≥ " },
    MINUS,
    FRACTION,
  ],
};

/** Signs a keyboard, and a phone's above all, makes hard to find. They go in at the cursor of the box last used. */
export function MathsKeys({ kind, boxId, onType }: { kind: PublicPaperAnswer["kind"]; boxId: string; onType: (text: string) => void }) {
  const press = (key: Key) => {
    const box = document.getElementById(boxId);
    if (!(box instanceof HTMLInputElement)) return;
    const [before = "", after = ""] = key.put.split("|");
    const from = box.selectionStart ?? box.value.length;
    const to = box.selectionEnd ?? from;
    onType(box.value.slice(0, from) + before + box.value.slice(from, to) + after + box.value.slice(to));
    const caret = from + before.length + (to - from);
    // Once React has written the new text into the box.
    window.requestAnimationFrame(() => {
      box.focus();
      box.setSelectionRange(caret, caret);
    });
  };
  return (
    <div className="ig-keys" role="group" aria-label="Maths signs">
      {KEYS[kind]?.map((key) => (
        // The box keeps the focus, so a phone's keyboard stays up.
        <button key={key.name} type="button" aria-label={key.name} title={key.name} onPointerDown={(e) => e.preventDefault()} onClick={() => press(key)}>
          {key.face}
        </button>
      ))}
    </div>
  );
}
