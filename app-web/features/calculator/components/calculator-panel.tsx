"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Trash, X } from "@phosphor-icons/react";
import { ROUNDINGS, show } from "@/lib/domain/calculator/format";
import { inWords } from "@/lib/domain/calculator/keys";
import { read } from "@/lib/domain/calculator/read";
import type { AngleMode, Hint } from "@/lib/domain/calculator/types";
import { act, closeCalculator, useDesk } from "../store";
import { useDrag } from "../use-drag";
import { useKeyboard } from "../use-keyboard";
import { BigAnswer, ExactAnswer } from "./answer";
import { Keypad } from "./keypad";
import { PaperRoll } from "./paper-roll";
import { SumLine } from "./sum-line";

const HINTS: Record<Hint, { text: string; fix?: AngleMode }> = {
  "looks-like-degrees": { text: "Angles are in radians now. Is yours in degrees?", fix: "deg" },
  "looks-like-radians": { text: "Angles are in degrees now. One with π is usually in radians.", fix: "rad" },
  "percent-of": { text: "10% on its own is 0.1. For 10% of 200, use 200 × 10%." },
  "function-stops-early": { text: "The function stops at the × or ÷. Use brackets to take in more." },
};
const MODES: Array<{ id: AngleMode; label: string; name: string }> = [
  { id: "deg", label: "Deg", name: "Angles in degrees" },
  { id: "rad", label: "Rad", name: "Angles in radians" },
];

export default function CalculatorPanel() {
  const { calc, note } = useDesk();
  const panel = useRef<HTMLElement>(null);
  const [second, setSecond] = useState(false);
  const { at, onPointerDown } = useDrag(panel);
  useKeyboard(panel);

  useEffect(() => {
    const before = document.activeElement;
    const box = panel.current;
    box?.focus({ preventScroll: true });
    return () => {
      delete document.documentElement.dataset.calc;
      // Back to the button that opened it, unless the student has already gone somewhere else.
      if (before instanceof HTMLElement && (document.activeElement === document.body || box?.contains(document.activeElement))) before.focus({ preventScroll: true });
    };
  }, []);
  // The page makes room for it, until it is moved: then it floats where it was put.
  useEffect(() => {
    document.documentElement.dataset.calc = at ? "loose" : "docked";
  }, [at]);

  const reading = useMemo(() => read(calc.tokens, calc.mode), [calc.tokens, calc.mode]);
  const { answer } = reading;
  const hint = answer?.hints[0] ? HINTS[answer.hints[0]] : null;
  const shown = answer && show(answer.value, calc.rounding);
  const said = calc.message ?? (calc.done && shown ? `${inWords(calc.tokens)} ${shown.rounded ? "is about" : "equals"} ${shown.text}${shown.exp === null ? "" : ` times 10 to the power ${shown.exp}`}` : "");

  return (
    <aside ref={panel} className="cal" aria-label="Calculator" tabIndex={-1} style={at ? { left: at.x, top: at.y, right: "auto", bottom: "auto" } : undefined}>
      <header className="cal-head" onPointerDown={onPointerDown}>
        <h2>Calculator</h2>
        <div className="cal-mode" role="group" aria-label="Angles">
          {MODES.map((m) => (
            <button key={m.id} type="button" aria-pressed={calc.mode === m.id} aria-label={m.name} title={m.name} onPointerDown={(e) => e.preventDefault()} onClick={() => act({ do: "mode", mode: m.id })}>
              {m.label}
            </button>
          ))}
        </div>
        {calc.history.length > 0 && (
          <button type="button" className="cal-icon" aria-label="Clear the list of sums" title="Clear the list of sums" onClick={() => act({ do: "forget" })}>
            <Trash size={18} aria-hidden />
          </button>
        )}
        <button type="button" className="cal-icon" aria-label="Put the calculator away" title="Put away (Esc)" onClick={closeCalculator}>
          <X size={18} aria-hidden />
        </button>
      </header>

      <div className="cal-screen">
        <PaperRoll lines={calc.done ? calc.history.slice(0, -1) : calc.history} rounding={calc.rounding} note={note} />
        <div className="cal-now">
          <div className="cal-line" role="img" aria-label={calc.tokens.length ? inWords(calc.tokens) : "Nothing typed yet"}>
            <SumLine tokens={calc.tokens} reading={reading} cursor={calc.done ? undefined : calc.cursor} onPlace={(to) => act({ do: "move", to })} />
          </div>
          {calc.message ? (
            <p className="cal-message">{calc.message}</p>
          ) : (
            <div className="cal-result">
              {answer && <ExactAnswer answer={answer} />}
              <BigAnswer answer={calc.tokens.length ? answer : null} rounding={calc.rounding} final={calc.done} />
            </div>
          )}
          {hint && !calc.message && (
            <p className="cal-hint">
              {hint.text}
              {hint.fix && (
                <button type="button" onClick={() => act({ do: "mode", mode: hint.fix as AngleMode })}>
                  Use {hint.fix === "deg" ? "degrees" : "radians"}
                </button>
              )}
            </p>
          )}
        </div>
        <p className="sr-only" role="status">
          {said}
        </p>
      </div>

      <div className="cal-round" role="group" aria-label="Round the answer to">
        {ROUNDINGS.map((r) => (
          <button key={r.id} type="button" aria-pressed={calc.rounding === r.id} aria-label={r.name} title={r.name} onPointerDown={(e) => e.preventDefault()} onClick={() => act({ do: "round", rounding: r.id })}>
            {r.label}
          </button>
        ))}
      </div>
      <Keypad second={second} onSecond={setSecond} />
    </aside>
  );
}
