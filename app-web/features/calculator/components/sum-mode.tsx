"use client";

import { useMemo } from "react";
import { ROUNDINGS, show } from "@/lib/domain/calculator/format";
import { inWords, MEMORY_KEYS, SCIENTIFIC_KEYS, STANDARD_KEYS } from "@/lib/domain/calculator/keys";
import { read } from "@/lib/domain/calculator/read";
import type { AngleMode, Hint } from "@/lib/domain/calculator/types";
import { act, useDesk } from "../store";
import { useSumKeys } from "../use-keyboard";
import { BigAnswer, ExactAnswer } from "./answer";
import { History } from "./history";
import { Keypad } from "./keypad";
import { AngleSwitch, Pick } from "./settings";
import { SumLine } from "./sum-line";

const HINTS: Record<Hint, { text: string; fix?: AngleMode }> = {
  "looks-like-degrees": { text: "Angles are in radians now. Is yours in degrees?", fix: "deg" },
  "looks-like-radians": { text: "Angles are in degrees now. One with π is usually in radians.", fix: "rad" },
  "percent-of": { text: "10% on its own is 0.1. For 10% of 200, use 200 × 10%." },
  "function-stops-early": { text: "The function stops at the × or ÷. Use brackets to take in more." },
};
const equals = () => act({ do: "equals" });

/** Standard and Scientific: the same line, history and memory, with fewer or more keys. */
export function SumMode({ scientific }: { scientific: boolean }) {
  const { calc, note } = useDesk();
  useSumKeys(act, equals);
  const reading = useMemo(() => read(calc.tokens, calc.mode), [calc.tokens, calc.mode]);
  const { answer } = reading;
  const hint = answer?.hints[0] ? HINTS[answer.hints[0]] : null;
  const shown = answer && show(answer.value, calc.rounding);
  const said = calc.message ?? (calc.done && shown ? `${inWords(calc.tokens)} ${shown.rounded ? "is about" : "equals"} ${shown.text}${shown.exp === null ? "" : ` times 10 to the power ${shown.exp}`}` : "");

  return (
    <div className="cal-body cal-sums" data-keys={scientific ? "scientific" : "standard"}>
      <History lines={calc.done ? calc.history.slice(0, -1) : calc.history} rounding={calc.rounding} note={note} />
      <div className="cal-now">
        <div className="cal-line" role="img" aria-label={calc.tokens.length ? inWords(calc.tokens) : "Nothing typed yet"}>
          <SumLine tokens={calc.tokens} reading={reading} cursor={calc.done ? undefined : calc.cursor} onPlace={(to) => act({ do: "move", to })} />
        </div>
        {calc.message ? (
          <p className="cal-message">{calc.message}</p>
        ) : (
          <div className="cal-result">
            {answer && <ExactAnswer answer={answer} />}
            {calc.tokens.length ? <BigAnswer answer={answer} rounding={calc.rounding} final={calc.done} /> : <span className="cal-big" data-final>0</span>}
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
        <p className="sr-only" role="status">
          {said}
        </p>
      </div>
      <div className="cal-settings">
        {scientific && <AngleSwitch mode={calc.mode} onMode={(mode) => act({ do: "mode", mode })} />}
        <Pick label="Round the answer to" value={calc.rounding} options={ROUNDINGS} onPick={(rounding) => act({ do: "round", rounding })} />
        <div className="cal-memory" role="group" aria-label="Memory">
          {MEMORY_KEYS.map((m) => (
            <button key={m.key} type="button" aria-label={m.name} title={m.name} disabled={m.needs && !calc.memory} onPointerDown={(e) => e.preventDefault()} onClick={() => act({ do: "memory", key: m.key })}>
              {m.key}
            </button>
          ))}
        </div>
      </div>
      <Keypad key={scientific ? "s" : "b"} keys={scientific ? SCIENTIFIC_KEYS : STANDARD_KEYS} columns={scientific ? 5 : 4} act={act} onEquals={equals} />
    </div>
  );
}
