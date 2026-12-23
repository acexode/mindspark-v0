"use client";

import { useState, type ReactNode } from "react";
import { pressEntry, showEntry } from "@/lib/domain/calculator/entry";
import { MAX_DATA, readDatum, summarise } from "@/lib/domain/calculator/statistics";
import { setDesk, useDesk } from "../store";
import { useModeKeys } from "../use-keyboard";
import { Figure } from "./figure";
import { entryKeyOf, numberKeys, Pad } from "./keypad";

/** "12×5" while it is typed: the number and how many times it comes. */
function pressDatum(text: string, key: string): string {
  const [number = "", times] = text.split("×");
  if (key === "×") return times === undefined && /\d/.test(number) ? `${text}×` : text;
  if (key === "clear") return "";
  if (times === undefined) return pressEntry(text, key);
  if (key === "back") return text.slice(0, -1);
  return /^\d$/.test(key) ? `${number}×${pressEntry(times, key)}` : text;
}

/** A list of numbers, or a frequency table, and everything an exam asks about it. */
export function StatisticsMode() {
  const { data } = useDesk();
  const [text, setText] = useState("");
  const datum = readDatum(text);
  const add = () => {
    if (!datum || data.length >= MAX_DATA) return;
    setDesk({ data: [...data, { ...datum, id: (data[data.length - 1]?.id ?? 0) + 1 }] });
    setText("");
  };
  const press = (key: string) => (key === "back" && !text ? setDesk({ data: data.slice(0, -1) }) : setText((t) => pressDatum(t, key)));
  useModeKeys((key, inside) => {
    if (key === "Enter" || key === "," || key === "=" || (key === " " && inside)) add();
    else if (key === "*" || (key === "x" && inside)) press("×");
    else {
      const k = entryKeyOf(key);
      if (!k) return false;
      press(k);
    }
    return true;
  });
  const s = summarise(data);
  const rows: Array<[string, ReactNode]> = s
    ? [
        ["Mean", <Figure key="v" value={s.mean} rounding={s.mean.n % 1 ? "4sf" : "full"} />],
        ["Median", <Figure key="v" value={s.median} />],
        ["Mode", s.modes.length ? s.modes.slice(0, 4).map((m, i) => <span key={i}>{i > 0 && ", "}<Figure value={m} /></span>) : "None"],
        ["Range", <Figure key="v" value={s.range} />],
        ["Standard deviation", <Figure key="v" value={s.deviation} rounding={s.deviation.n % 1 ? "4sf" : "full"} />],
        ["Variance", <Figure key="v" value={s.variance} rounding={s.variance.n % 1 ? "4sf" : "full"} />],
        ["Total", <Figure key="v" value={s.sum} />],
        ["How many", s.n.toLocaleString("en-GB")],
        ...(s.sampleDeviation ? ([["S.D. of a sample (n − 1)", <Figure key="v" value={s.sampleDeviation} rounding={s.sampleDeviation.n % 1 ? "4sf" : "full"} />]] as Array<[string, ReactNode]>) : []),
      ]
    : [];
  const [number = "", times] = text.split("×");
  return (
    <div className="cal-body cal-stats">
      <div className="cal-basis">
        {data.length === 0 ? (
          <p className="cal-blank">Type a number and press Add. For a frequency table, type 12 × 5 to add 12 five times.</p>
        ) : (
          <ul className="cal-data" aria-label="Your numbers. Press one to take it out">
            {data.map((d) => (
              <li key={d.id}>
                <button type="button" title="Take it out" onClick={() => setDesk({ data: data.filter((x) => x.id !== d.id) })}>
                  <span className="sr-only">Take out </span>
                  <Figure value={d.value} />
                  {d.count > 1 && <small> × {d.count}</small>}
                </button>
              </li>
            ))}
          </ul>
        )}
        {s && (
          <dl className="cal-rows cal-results">
            {rows.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="sr-only" role="status">{data.length ? `${data.length} added` : ""}</p>
        <p className="cal-entry" aria-label="Number being typed">
          <span className="cal-big" data-final={Boolean(text)}>
            {showEntry(number) || "0"}
            {times !== undefined && <> × {times}</>}
          </span>
        </p>
      </div>
      <Pad columns={4} keys={numberKeys(press, [{ face: "×", name: "How many times it comes", kind: "sign", press: () => press("×") }, { face: "Add", name: "Add to the list", kind: "equals", press: add, disabled: !datum }])} />
    </div>
  );
}
