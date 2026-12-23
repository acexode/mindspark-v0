"use client";

import { Trash } from "@phosphor-icons/react";
import { useEffect, useRef } from "react";
import { show, type Rounding } from "@/lib/domain/calculator/format";
import { inWords } from "@/lib/domain/calculator/keys";
import type { Line } from "@/lib/domain/calculator/machine";
import { read } from "@/lib/domain/calculator/read";
import { act } from "../store";
import { Figure } from "./figure";
import { SumLine } from "./sum-line";

/** The sums done so far, newest at the bottom. Tap a sum to change it, or its answer to use it in the next one. */
export function History({ lines, rounding, note }: { lines: Line[]; rounding: Rounding; note: string | null }) {
  const roll = useRef<HTMLDivElement>(null);
  const count = lines.length;
  // The newest sum stays in view, also when a hint below takes some of the height.
  useEffect(() => {
    const box = roll.current;
    if (!box) return;
    const toEnd = () => void (box.scrollTop = box.scrollHeight);
    toEnd();
    const watch = new ResizeObserver(toEnd);
    watch.observe(box);
    return () => watch.disconnect();
  }, [count]);

  return (
    <section className="cal-history" aria-label="History">
      <header className="cal-history__head">
        <h3>History</h3>
        {count > 0 && (
          <button type="button" className="cal-icon" aria-label="Clear the history" title="Clear the history" onClick={() => act({ do: "forget" })}>
            <Trash size={17} aria-hidden />
          </button>
        )}
      </header>
      <div className="cal-roll" ref={roll}>
        {count === 0 ? (
          <p className="cal-roll__empty">{note ?? "Your sums will be listed here."}</p>
        ) : (
          <ol>
            {lines.map((line) => {
              const { text, exp } = show(line.value, rounding);
              const said = `${text}${exp === null ? "" : ` × 10^${exp}`}${line.angle ? "°" : ""}`;
              return (
                <li key={line.id}>
                  <button type="button" className="cal-roll__sum" onClick={() => act({ do: "edit", line })} aria-label={`Change the sum: ${inWords(line.tokens)}`} title="Change this sum">
                    <SumLine tokens={line.tokens} reading={read(line.tokens, line.mode)} /> =
                  </button>
                  <button type="button" className="cal-roll__answer" onClick={() => act({ do: "use", line })} aria-label={`Use the answer ${said}`} title="Use this answer">
                    <Figure value={line.value} rounding={rounding} after={line.angle ? "°" : ""} />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}
