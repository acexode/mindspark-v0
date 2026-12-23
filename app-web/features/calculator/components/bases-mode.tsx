"use client";

import { BASES, changeBase, COMMON_BASES, DIGITS, inBase, isDigitIn, pressBase, subscript, workOut } from "@/lib/domain/calculator/bases";
import { CalcError } from "@/lib/domain/calculator/types";
import { setDesk, useDesk } from "../store";
import { useModeKeys } from "../use-keyboard";
import { Pad, type PadKey } from "./keypad";
import { Pick } from "./settings";

const press = (key: string) => setDesk((d) => ({ bases: pressBase(d.bases, key) }));
const use = (base: number) => setDesk((d) => ({ bases: changeBase(d.bases, base) }));
const NAMES: Record<string, string> = { "+": "plus", "−": "minus", "×": "times", "÷": "divided by", mod: "remainder after dividing by", and: "and", or: "or", xor: "exclusive or" };
const LAYOUT = ["and", "or", "xor", "AC", "⌫", "C", "D", "E", "F", "÷", "B", "7", "8", "9", "×", "A", "4", "5", "6", "−", "mod", "1", "2", "3", "+", "0", "="];
const KEYBOARD: Record<string, string> = { "*": "×", x: "×", "/": "÷", "-": "−", "+": "+", "&": "and", "|": "or", "^": "xor", "%": "mod", "=": "equals", Enter: "equals", Backspace: "back", Delete: "clear" };

/** Sums in base 2 to 16, with the answer in the bases asked for most. Changing base keeps the number's value. */
export function BasesMode() {
  const { bases } = useDesk();
  useModeKeys((key, inside) => {
    const digit = key.toUpperCase();
    const to = KEYBOARD[key] ?? (DIGITS.includes(digit) && digit.length === 1 && (inside || /\d/.test(digit)) ? digit : null);
    if (!to || (!inside && (key === "x" || key === "Delete"))) return false;
    press(to);
    return true;
  });
  let answer: ReturnType<typeof workOut> | null = null;
  let problem: string | null = null;
  try {
    answer = workOut(bases);
  } catch (error) {
    if (!(error instanceof CalcError)) throw error;
    problem = error.unfinished ? null : error.message;
  }
  const listed = [...new Set([...COMMON_BASES, bases.base])].sort((a, b) => a - b);

  const keys = LAYOUT.map((face): PadKey => {
    if (face === "AC") return { face: "Clear", name: "Clear", kind: "fn", press: () => press("clear") };
    if (face === "⌫") return { face, name: "Delete", kind: "fn", press: () => press("back") };
    if (face === "=") return { face, name: "Equals", kind: "equals", press: () => press("equals"), wide: 2 };
    if (NAMES[face]) return { face: /^[a-z]/.test(face) ? face.toUpperCase() : face, name: NAMES[face]!, kind: /^[a-z]/.test(face) ? "fn" : "sign", press: () => press(face) };
    return { face, name: `Digit ${face}`, kind: "digit", press: () => press(face), disabled: !isDigitIn(face, bases.base), wide: face === "0" ? 3 : undefined };
  });

  return (
    <div className="cal-body cal-bases">
      <div className="cal-basis">
        <div className="cal-now">
          <p className="cal-line cal-digits">
            {bases.tokens.map((t, i) => (NAMES[t] ? <span key={i}> {t} </span> : t)).concat(<sub key="b">{bases.base}</sub>)}
          </p>
          {problem ? (
            <p className="cal-message">{problem}</p>
          ) : (
            <p className="cal-result cal-digits">
              <span className="cal-big" data-final={bases.done} data-long={answer && inBase(answer.value, bases.base).length > 12 ? 2 : undefined}>
                {answer ? inBase(answer.value, bases.base) : "0"}
                {answer && answer.remainder !== null && <small> remainder {inBase(answer.remainder, bases.base)}</small>}
              </span>
            </p>
          )}
          <p className="sr-only" role="status">{bases.done && answer ? `${inBase(answer.value, bases.base)} in base ${bases.base}, ${answer.value} in base 10` : ""}</p>
        </div>
        <div className="cal-settings">
          <span>Working in</span>
          <Pick label="Base to work in" value={String(bases.base)} options={BASES.map((b) => ({ id: String(b), name: `Base ${b}` }))} onPick={(b) => use(Number(b))} />
        </div>
        <ul className="cal-rows" aria-label="The same number in other bases">
          {listed.map((b) => (
            <li key={b}>
              <button type="button" aria-pressed={b === bases.base} onClick={() => use(b)} title={`Work in base ${b}`}>
                <span>Base {b}</span>
                <b className="cal-digits">{answer ? `${inBase(answer.value, b)}${subscript(b)}` : "0"}</b>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <Pad columns={5} keys={keys} />
    </div>
  );
}
