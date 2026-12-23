"use client";

import { useState } from "react";
import { away, between, gapInWords, inFull, many } from "@/lib/domain/calculator/dates";

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const whole = (text: string, most: number) => Math.min(Number(text.replace(/\D/g, "")) || 0, most);

/** How long between two dates, or the date some time from one. */
export function DatesMode() {
  const [task, setTask] = useState<"between" | "away">("between");
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [by, setBy] = useState({ years: "", months: "", days: "" });
  const [back, setBack] = useState(false);
  const gap = between(from, to);
  const way = back ? -1 : 1;
  const landed = away(from, { months: way * (whole(by.years, 999) * 12 + whole(by.months, 9999)), days: way * whole(by.days, 99_999) });
  return (
    <div className="cal-body cal-dates">
      <div className="cal-switch" role="group" aria-label="What to work out">
        <button type="button" aria-pressed={task === "between"} onClick={() => setTask("between")}>Between two dates</button>
        <button type="button" aria-pressed={task === "away"} onClick={() => setTask("away")}>Add or take away</button>
      </div>
      <label className="cal-field">
        <span>From</span>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      {task === "between" ? (
        <label className="cal-field">
          <span>To</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      ) : (
        <>
          <div className="cal-switch" role="group" aria-label="Which way">
            <button type="button" aria-pressed={!back} onClick={() => setBack(false)}>Add</button>
            <button type="button" aria-pressed={back} onClick={() => setBack(true)}>Take away</button>
          </div>
          <div className="cal-three">
            {(["years", "months", "days"] as const).map((part) => (
              <label key={part} className="cal-field">
                <span>{part[0]!.toUpperCase() + part.slice(1)}</span>
                <input inputMode="numeric" placeholder="0" value={by[part]} onChange={(e) => setBy({ ...by, [part]: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
              </label>
            ))}
          </div>
        </>
      )}
      <div className="cal-outcome" role="status">
        {task === "between" ? (
          gap ? (
            <>
              <b>{gapInWords(gap)}</b>
              {gap.days > 0 && (
                <span>
                  {many(gap.days, "day")} in all{gap.days >= 7 && `, or ${many(Math.floor(gap.days / 7), "week")}${gap.days % 7 ? ` and ${many(gap.days % 7, "day")}` : ""}`}
                </span>
              )}
            </>
          ) : (
            <span>Choose both dates.</span>
          )
        ) : (
          <b>{landed ? inFull(landed) : "Choose a date."}</b>
        )}
      </div>
    </div>
  );
}
