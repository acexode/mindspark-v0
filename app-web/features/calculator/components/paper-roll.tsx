"use client";

import { useEffect, useRef } from "react";
import { show, type Rounding } from "@/lib/domain/calculator/format";
import { inWords } from "@/lib/domain/calculator/keys";
import type { Line } from "@/lib/domain/calculator/machine";
import { read } from "@/lib/domain/calculator/read";
import { act } from "../store";
import { SumLine } from "./sum-line";

/** The sums done so far, newest at the bottom. Tap a sum to change it, or its answer to use it in the next one. */
export function PaperRoll({ lines, rounding, note }: { lines: Line[]; rounding: Rounding; note: string | null }) {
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
    <div className="cal-roll" ref={roll}>
      {lines.length === 0 ? (
        <p className="cal-roll__empty">
          {note ?? (
            <>
              Type it the way you&apos;d write it:
              <br />
              <b>sin 30</b>, <b>2π</b>, <b>√(16 + 9)</b>
            </>
          )}
        </p>
      ) : (
        <ol>
          {lines.map((line) => {
            const shown = show(line.value, rounding);
            const text = `${shown.text}${shown.exp === null ? "" : ` × 10^${shown.exp}`}${line.angle ? "°" : ""}`;
            return (
              <li key={line.id}>
                <button type="button" className="cal-roll__sum" onClick={() => act({ do: "edit", line })} aria-label={`Change the sum: ${inWords(line.tokens)}`} title="Change this sum">
                  <SumLine tokens={line.tokens} reading={read(line.tokens, line.mode)} />
                </button>
                <button type="button" className="cal-roll__answer" onClick={() => act({ do: "use", line })} aria-label={`Use the answer ${text}`} title="Use this answer">
                  {shown.rounded ? "≈" : "="} {shown.text}
                  {shown.exp !== null && (
                    <>
                      {" × 10"}
                      <sup>{String(shown.exp).replace("-", "−")}</sup>
                    </>
                  )}
                  {line.angle && "°"}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
