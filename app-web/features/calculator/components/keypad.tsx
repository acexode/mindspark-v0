"use client";

import { Backspace } from "@phosphor-icons/react";
import { useState } from "react";
import type { Key } from "@/lib/domain/calculator/keys";
import type { Action } from "@/lib/domain/calculator/machine";

/** Splits "sin⁻¹" and "10ˣ" so the raised part can be drawn as one. */
const Face = ({ text }: { text: string }) => {
  if (text === "⌫") return <Backspace size={20} aria-hidden />;
  if (text === "2nd") return <span>2<sup>nd</sup></span>;
  if (text === "ʸ√x" || text === "∛") {
    return (
      <span>
        <sup>{text === "∛" ? 3 : <i>y</i>}</sup>√{text === "∛" ? "" : <i>x</i>}
      </span>
    );
  }
  const m = /^(.*?)(⁻¹|²|³|ˣ|ʸ)$/.exec(text);
  const raised: Record<string, string> = { "⁻¹": "−1", "²": "2", "³": "3", "ˣ": "x", "ʸ": "y" };
  // Letters that stand for a number are written in italics, as in a textbook. Names (sin, log) are not.
  const plain = (s: string) => (s === "x" || s === "y" ? <i>{s}</i> : s);
  return m ? (
    <span>
      {plain(m[1]!)}
      <sup>{/[xy]/.test(raised[m[2]!]!) ? <i>{raised[m[2]!]}</i> : raised[m[2]!]}</sup>
    </span>
  ) : text === "n!" ? (
    <span><i>n</i>!</span>
  ) : (
    <span>{plain(text)}</span>
  );
};

/** One key as it is drawn, whatever mode it is in. */
export interface PadKey {
  face: string;
  name: string;
  kind: Key["kind"];
  press(): void;
  pressed?: boolean;
  disabled?: boolean;
  /** How many places it takes in its row. */
  wide?: number;
}

/** A block of keys. The panel keeps the focus, so Enter after a click means = and not the same key again. */
export function Pad({ keys, columns, label = "Keys" }: { keys: PadKey[]; columns: number; label?: string }) {
  return (
    <div className="cal-keys" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }} role="group" aria-label={label}>
      {keys.map((k) => (
        <button
          key={k.name}
          type="button"
          className="cal-key"
          data-kind={k.kind}
          aria-label={k.name}
          aria-pressed={k.pressed}
          disabled={k.disabled}
          title={/^[\dA-F.=]$/.test(k.face) ? undefined : k.name}
          style={k.wide ? { gridColumn: `span ${k.wide}` } : undefined}
          onPointerDown={(e) => e.preventDefault()}
          onClick={k.press}
        >
          <Face text={k.face} />
        </button>
      ))}
    </div>
  );
}

interface KeypadProps {
  keys: Key[];
  columns: number;
  act(action: Action): void;
  onEquals(): void;
}
/** The keys of a line typed like a sum, with 2nd to turn some of them over. */
export function Keypad({ keys, columns, act, onEquals }: KeypadProps) {
  const [second, setSecond] = useState(false);
  const push = (key: Key) => {
    if (key.does === "second") return setSecond(!second);
    if (key.does === "equals") onEquals();
    else if (key.does) act({ do: key.does });
    else {
      const types = second && key.second ? key.second.types : key.types;
      if (types) act({ do: "type", tokens: types });
    }
    setSecond(false);
  };
  return (
    <Pad
      columns={columns}
      keys={keys.map((key) => {
        const now = second && key.second ? key.second : key;
        return { face: now.face, name: now.name, kind: key.kind, pressed: key.does === "second" ? second : undefined, press: () => push(key) };
      })}
    />
  );
}

/** Digits, a point and what changes them: for the modes that take one number at a time. */
export function numberKeys(press: (key: string) => void, last: PadKey[]): PadKey[] {
  const digit = (d: string): PadKey => ({ face: d, name: d, kind: "digit", press: () => press(d) });
  return [
    ...["7", "8", "9"].map(digit),
    { face: "⌫", name: "Delete", kind: "fn", press: () => press("back") },
    ...["4", "5", "6"].map(digit),
    { face: "C", name: "Clear", kind: "fn", press: () => press("clear") },
    ...["1", "2", "3"].map(digit),
    ...last.slice(0, 1),
    { face: "±", name: "Change the sign", kind: "digit", press: () => press("negate") },
    digit("0"),
    { face: ".", name: "point", kind: "digit", press: () => press(".") },
    ...last.slice(1),
  ];
}
/** The same keys on a real keyboard. */
export const entryKeyOf = (key: string): string | null => (/^[\d.]$/.test(key) ? key : ({ ",": ".", Backspace: "back", Delete: "clear", "-": "negate" }[key] ?? null));
