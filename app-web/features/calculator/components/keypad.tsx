"use client";

import { FUNCTION_KEYS, NUMBER_KEYS, type Key } from "@/lib/domain/calculator/keys";
import { act } from "../store";

interface KeypadProps {
  second: boolean;
  onSecond(on: boolean): void;
}

/** Splits "sin⁻¹" and "10ˣ" so the raised part can be drawn as one. */
const Face = ({ text }: { text: string }) => {
  const m = /^(.*?)(⁻¹|²|³|ˣ|ʸ)$/.exec(text);
  const raised: Record<string, string> = { "⁻¹": "−1", "²": "2", "³": "3", "ˣ": "x", "ʸ": "y" };
  if (text === "ʸ√x" || text === "∛") {
    return (
      <span>
        <sup>{text === "∛" ? 3 : "y"}</sup>√{text === "∛" ? "" : "x"}
      </span>
    );
  }
  return m ? (
    <span>
      {m[1]}
      <sup>{raised[m[2]]}</sup>
    </span>
  ) : (
    <span>{text}</span>
  );
};

export function Keypad({ second, onSecond }: KeypadProps) {
  const push = (key: Key) => {
    if (key.does === "second") return onSecond(!second);
    if (key.does) act({ do: key.does });
    else {
      const types = second && key.second ? key.second.types : key.types;
      if (types) act({ do: "type", tokens: types });
    }
    if (second) onSecond(false);
  };
  const button = (key: Key) => {
    const now = second && key.second ? key.second : key;
    return (
      <button
        type="button"
        key={key.name}
        className="cal-key"
        data-kind={key.kind}
        data-shifted={(second && Boolean(key.second)) || undefined}
        aria-label={now.name}
        aria-pressed={key.does === "second" ? second : undefined}
        title={/^[\d.=]$/.test(now.face) ? undefined : now.name}
        // The panel keeps the focus, so Enter after a click means = and not the same key again.
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => push(key)}
      >
        {key.second && !second && (
          <span className="cal-key__second" aria-hidden>
            <Face text={key.second.face} />
          </span>
        )}
        <Face text={now.face} />
      </button>
    );
  };
  return (
    <div className="cal-pad">
      <div className="cal-keys" data-pad="functions" role="group" aria-label="Functions">
        {FUNCTION_KEYS.map(button)}
      </div>
      <div className="cal-keys" data-pad="numbers" role="group" aria-label="Numbers">
        {NUMBER_KEYS.map(button)}
      </div>
    </div>
  );
}
