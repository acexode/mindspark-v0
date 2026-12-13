"use client";

import { useState } from "react";

type Op = "+" | "−" | "×" | "÷";

function apply(a: number, b: number, op: Op): number {
  switch (op) {
    case "+":
      return a + b;
    case "−":
      return a - b;
    case "×":
      return a * b;
    case "÷":
      return b === 0 ? NaN : a / b;
  }
}

function show(n: number): string {
  if (!Number.isFinite(n)) return "Error";
  const s = String(Number(n.toPrecision(12)));
  return s.length > 14 ? n.toExponential(6) : s;
}

/** A basic on-screen calculator, like the one in the JAMB CBT. Evaluates left to right, no parsing of typed text. */
export function Calculator({ onClose }: { onClose: () => void }) {
  const [display, setDisplay] = useState("0");
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState<Op | null>(null);
  const [fresh, setFresh] = useState(true);

  const digit = (d: string) => {
    if (display === "Error") return reset(d === "." ? "0." : d);
    if (fresh) {
      setDisplay(d === "." ? "0." : d);
      setFresh(false);
      return;
    }
    if (d === "." && display.includes(".")) return;
    if (display.length >= 14) return;
    setDisplay(display === "0" && d !== "." ? d : display + d);
  };
  const reset = (next = "0") => {
    setDisplay(next);
    setAcc(null);
    setOp(null);
    setFresh(next === "0");
  };
  const operate = (next: Op | null) => {
    const value = Number(display);
    const result = acc !== null && op && !fresh ? apply(acc, value, op) : acc ?? value;
    setAcc(next ? result : null);
    setDisplay(show(next ? result : acc !== null && op && !fresh ? result : value));
    setOp(next);
    setFresh(true);
  };
  const unary = (f: (n: number) => number) => {
    setDisplay(show(f(Number(display))));
    setFresh(true);
  };

  const keys: Array<[string, () => void, string?]> = [
    ["C", () => reset(), "fn"],
    ["√", () => unary(Math.sqrt), "fn"],
    ["%", () => unary((n) => n / 100), "fn"],
    ["÷", () => operate("÷"), "op"],
    ["7", () => digit("7")],
    ["8", () => digit("8")],
    ["9", () => digit("9")],
    ["×", () => operate("×"), "op"],
    ["4", () => digit("4")],
    ["5", () => digit("5")],
    ["6", () => digit("6")],
    ["−", () => operate("−"), "op"],
    ["1", () => digit("1")],
    ["2", () => digit("2")],
    ["3", () => digit("3")],
    ["+", () => operate("+"), "op"],
    ["±", () => unary((n) => -n), "fn"],
    ["0", () => digit("0")],
    [".", () => digit(".")],
    ["=", () => operate(null), "eq"],
  ];

  return (
    <div className="calc" role="dialog" aria-label="Calculator">
      <div className="calc__head">
        <span>Calculator</span>
        <button type="button" className="calc__close" onClick={onClose} aria-label="Close calculator">
          ×
        </button>
      </div>
      <output className="calc__display" aria-live="polite">
        {op && acc !== null && <small>{show(acc)} {op}</small>}
        {display}
      </output>
      <div className="calc__keys">
        {keys.map(([label, run, kind]) => (
          <button type="button" key={label} className="calc__key" data-kind={kind} onClick={run}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
