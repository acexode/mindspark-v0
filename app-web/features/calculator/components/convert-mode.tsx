"use client";

import { ArrowsDownUp } from "@phosphor-icons/react";
import { convert, howTo, unitOf, type Converter } from "@/lib/domain/calculator/convert";
import { entryValue, pressEntry, showEntry } from "@/lib/domain/calculator/entry";
import { inSpeech } from "@/lib/domain/calculator/format";
import { setDesk, useDesk } from "../store";
import { useModeKeys } from "../use-keyboard";
import { ExactAnswer } from "./answer";
import { Figure } from "./figure";
import { entryKeyOf, numberKeys, Pad } from "./keypad";
import { Pick } from "./settings";

export const pressAmount = (key: string) => setDesk(({ amount, fresh }) => ({ amount: pressEntry(fresh && /^[\d.]$/.test(key) ? "" : amount, key), fresh: false }));

/** One unit into another, with the step to do it by hand. */
export function ConvertMode({ converter }: { converter: Converter }) {
  const { amount, units } = useDesk();
  const { from, to } = units[converter.id] ?? converter;
  const choose = (next: { from?: string; to?: string }) => {
    // Choosing the other side's unit swaps the two.
    const chosen = { from: next.from ?? (next.to === from ? to : from), to: next.to ?? (next.from === to ? from : to) };
    setDesk((d) => ({ units: { ...d.units, [converter.id]: chosen } }));
  };
  useModeKeys((key) => {
    const press = entryKeyOf(key);
    if (press) pressAmount(press);
    return press !== null;
  });

  const value = entryValue(amount);
  const answer = value && convert(converter, value, from, to);
  const options = converter.units.map((u) => ({ id: u.id, name: u.name }));
  return (
    <div className="cal-body cal-convert">
      <div className="cal-sides">
        <div className="cal-side">
          <Pick label="From" value={from} options={options} onPick={(id) => choose({ from: id })} />
          <p className="cal-side__figure" data-on>
            {showEntry(amount) || "0"} <span>{unitOf(converter, from).short}</span>
          </p>
        </div>
        <button type="button" className="cal-icon cal-swap" aria-label="Swap the two units" title="Swap the two units" onClick={() => choose({ from: to, to: from })}>
          <ArrowsDownUp size={18} aria-hidden />
        </button>
        <div className="cal-side">
          <Pick label="To" value={to} options={options} onPick={(id) => choose({ to: id })} />
          <p className="cal-side__figure">
            {answer ? <Figure value={answer} /> : "0"} <span>{unitOf(converter, to).short}</span>
          </p>
          {answer && converter.id === "angle" && <ExactAnswer answer={{ value: answer, angle: false }} />}
        </div>
        <p className="cal-how">
          <b>By hand:</b> {howTo(converter, from, to)}
        </p>
        <p className="sr-only" role="status">
          {answer ? `${showEntry(amount)} ${unitOf(converter, from).name} is ${inSpeech(answer)} ${unitOf(converter, to).name}` : ""}
        </p>
      </div>
      <Pad columns={4} keys={numberKeys(pressAmount, [{ face: "00", name: "double zero", kind: "digit", press: () => ["0", "0"].forEach(pressAmount) }, { face: "⇅", name: "Swap", kind: "equals", press: () => choose({ from: to, to: from }) }])} />
    </div>
  );
}
