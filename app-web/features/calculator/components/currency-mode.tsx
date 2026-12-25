"use client";

import { ArrowsDownUp } from "@phosphor-icons/react";
import { entryValue, showEntry } from "@/lib/domain/calculator/entry";
import { inSpeech } from "@/lib/domain/calculator/format";
import { over, times } from "@/lib/domain/calculator/operate";
import { useCurriculum } from "@/components/layout/curriculum-context";
import { setDesk, useDesk } from "../store";
import { useModeKeys } from "../use-keyboard";
import { pressAmount } from "./convert-mode";
import { Figure } from "./figure";
import { entryKeyOf, numberKeys, Pad } from "./keypad";
import { Pick } from "./settings";

const OTHERS = ["Indian rupee", "Pakistani rupee", "Singapore dollar", "Malaysian ringgit", "Egyptian pound", "Kenyan shilling", "Australian dollar", "Japanese yen"].map((name) => ({ id: name, name }));
const CURRENCIES = ["US dollar", "British pound", "Euro", "CFA franc", "Ghanaian cedi", "South African rand", "Chinese yuan", "Canadian dollar", "Saudi riyal", "UAE dirham"].map((name) => ({ id: name, name }));

/** Naira and another currency (or any two, for an IGCSE student), at a rate the student types: a rate kept in the app would soon be wrong. */
export function CurrencyMode() {
  const { amount, money } = useDesk();
  const anyTwo = useCurriculum() === "igcse";
  const options = anyTwo ? [...CURRENCIES, ...OTHERS] : CURRENCIES;
  const base = anyTwo ? money.base : "naira";
  const change = (next: Partial<typeof money>) => setDesk((d) => ({ money: { ...d.money, ...next } }));
  useModeKeys((key) => {
    const press = entryKeyOf(key);
    if (press) pressAmount(press);
    return press !== null;
  });
  const rate = entryValue(money.rate);
  const value = entryValue(amount);
  const good = rate && rate.n > 0 ? rate : null;
  const answer = value && good ? (money.toNaira ? times(value, good) : over(value, good)) : null;
  const other = <Pick label="Currency" value={money.currency} options={anyTwo ? options.filter((c) => c.id !== money.base) : options} onPick={(currency) => change({ currency, rate: "" })} />;
  const home = anyTwo ? (
    <Pick label="Second currency" value={money.base} options={options.filter((c) => c.id !== money.currency)} onPick={(next) => change({ base: next, rate: "" })} />
  ) : (
    <p className="cal-side__name">Nigerian naira</p>
  );
  const swap = () => change({ toNaira: !money.toNaira });
  return (
    <div className="cal-body cal-convert">
      <div className="cal-sides">
        <div className="cal-side">
          {money.toNaira ? other : home}
          <p className="cal-side__figure" data-on>{showEntry(amount) || "0"}</p>
        </div>
        <button type="button" className="cal-icon cal-swap" aria-label="Swap the two currencies" title="Swap the two currencies" onClick={swap}>
          <ArrowsDownUp size={18} aria-hidden />
        </button>
        <div className="cal-side">
          {money.toNaira ? home : other}
          <p className="cal-side__figure">{answer ? <Figure value={answer} rounding="2dp" /> : "–"}</p>
        </div>
        <label className="cal-rate">
          <span>
            {anyTwo ? base : "Naira"} for 1 {money.currency}
          </span>
          <input inputMode="decimal" autoComplete="off" placeholder="Type the rate" value={money.rate} onChange={(e) => change({ rate: e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 12) })} />
        </label>
        <p className="cal-how">Rates change every day. Use the one in the question, or today&apos;s from a bank.</p>
        <p className="sr-only" role="status">
          {answer ? `${showEntry(amount)} ${money.toNaira ? money.currency : base} is ${inSpeech(answer, "2dp")} ${money.toNaira ? base : money.currency}` : ""}
        </p>
      </div>
      <Pad columns={4} keys={numberKeys(pressAmount, [{ face: "00", name: "double zero", kind: "digit", press: () => ["0", "0"].forEach(pressAmount) }, { face: "⇅", name: "Swap", kind: "equals", press: swap }])} />
    </div>
  );
}
