"use client";

import { Fragment, useEffect, useRef, type MouseEvent } from "react";
import { faceOf } from "@/lib/domain/calculator/keys";
import type { Reading, Span } from "@/lib/domain/calculator/read";
import type { Token } from "@/lib/domain/calculator/types";

const within = (spans: Span[], i: number) => spans.filter((s) => s.from <= i && i < s.to).length;
const isDigit = (t: Token | undefined) => typeof t === "string" && /^\d$/.test(t);

/** Where a comma goes: after a digit with 3, 6, 9… more before the point. */
function commaAfter(tokens: Token[], i: number): boolean {
  if (!isDigit(tokens[i]) || !isDigit(tokens[i + 1])) return false;
  let start = i;
  while (isDigit(tokens[start - 1])) start -= 1;
  if (tokens[start - 1] === ".") return false;
  let right = 0;
  while (isDigit(tokens[i + 1 + right])) right += 1;
  return right % 3 === 0;
}

interface SumLineProps {
  tokens: Token[];
  reading: Pick<Reading, "raised" | "rooted" | "implied">;
  /** Leave out on the paper roll: nothing is being typed there. */
  cursor?: number;
  onPlace?(at: number): void;
}

/**
 * A sum drawn as it is written: powers raised, a line over what is under a root. Grey brackets are ones the
 * calculator added to show how it reads the sum.
 */
export function SumLine({ tokens, reading, cursor, onPlace }: SumLineProps) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (cursor === undefined) return;
    const row = box.current;
    const mark = row?.querySelector<HTMLElement>(".cal-cursor");
    if (!row || !mark) return;
    const at = mark.offsetLeft;
    if (at < row.scrollLeft + 12 || at > row.scrollLeft + row.clientWidth - 12) row.scrollLeft = at - row.clientWidth * 0.7;
  }, [cursor, tokens]);

  const place = (event: MouseEvent<HTMLSpanElement>) => {
    if (!onPlace) return;
    const hit = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-i]") : null;
    if (!hit) return onPlace(tokens.length);
    const { left, width } = hit.getBoundingClientRect();
    onPlace(Number(hit.dataset.i) + (event.clientX > left + width / 2 ? 1 : 0));
  };

  const up = (i: number) => Math.min(within(reading.raised, i), 2) || undefined;
  /** The cursor is raised while the next digit would join the power. */
  const cursorUp = (at: number) => Math.min(reading.raised.filter((s) => s.from <= at && (at < s.to || (at === s.to && tokens[at - 1] !== ")"))).length, 2) || undefined;
  const mark = (at: number) => (
    <>
      {cursor === at && <span className="cal-cursor" data-up={cursorUp(at)} />}
      {[...reading.raised, ...reading.rooted].some((s) => s.from === at && s.to === at) && (
        <span className="cal-gap" data-up={reading.raised.some((s) => s.from === at && s.to === at) ? 1 : undefined} />
      )}
    </>
  );
  const open = Math.max(tokens.filter((t) => t === "(").length - tokens.filter((t) => t === ")").length, 0);

  return (
    <span ref={box} className="cal-sum" onClick={place} data-long={tokens.length > 20 || undefined}>
      {tokens.map((t, i) => {
        const kind = typeof t === "object" ? "ans" : t === "x" || t === "y" ? "letter" : /^[\d.]$/.test(t) ? undefined : ["+", "−", "×", "÷", "C", "P", "=", "<", "≤", ">", "≥"].includes(t) ? "sign" : /^[a-z]{2}/.test(t) ? "fn" : undefined;
        return (
          <Fragment key={i}>
            {mark(i)}
            {reading.implied.some((s) => s.from === i) && <span className="cal-ghost">(</span>}
            {t !== "^" && (
              <span data-i={i} data-kind={up(i) && kind === "sign" ? undefined : kind} data-up={up(i)} data-under={within(reading.rooted, i) > 0 || undefined}>
                {faceOf(t)}
                {commaAfter(tokens, i) && ","}
              </span>
            )}
            {reading.implied.some((s) => s.to === i + 1) && <span className="cal-ghost">)</span>}
          </Fragment>
        );
      })}
      {mark(tokens.length)}
      {open > 0 && <span className="cal-ghost">{")".repeat(open)}</span>}
    </span>
  );
}
