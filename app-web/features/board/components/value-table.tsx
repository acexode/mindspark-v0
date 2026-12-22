"use client";

import { useState } from "react";
import type { Fn } from "@/lib/domain/board/graphs/curve";
import { snap } from "@/lib/domain/board/graphs/features";
import { tidy } from "@/lib/domain/board/graphs/ticks";
import type { Ink } from "@/lib/domain/board/types";
import { MathText } from "@/components/ui/math-text";

const ROWS = 9;

/** The table of values every graph question starts with, for any run of x; also how to read a curve without seeing it. */
export function ValueTable({ curves, step }: { curves: Array<{ id: string; ink: Ink; latex: string; fn: Fn }>; step: number }) {
  const [from, setFrom] = useState(-3);
  if (curves.length === 0) return null;
  // Angles are tabled from 0, everything else from a little below it.
  const first = (from + (step >= 10 ? 3 : 0)) * step;
  const xs = Array.from({ length: ROWS }, (_, i) => first + i * step);
  return (
    <details className="bd-values">
      <summary>Table of values</summary>
      <div className="bd-values__scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <i>x</i>
              </th>
              {curves.map((c) => (
                <th key={c.id} scope="col" data-ink={c.ink}>
                  <MathText text={`$${c.latex.replace(/^.*?y\s*=\s*/, "")}$`} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {xs.map((x) => (
              <tr key={x}>
                <th scope="row">{tidy(x, 3)}</th>
                {curves.map((c) => {
                  const y = c.fn(x);
                  return <td key={c.id}>{Number.isNaN(y) ? "none" : tidy(snap(y), 3)}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bd-values__move">
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFrom((f) => f - 3)}>
          Lower x
        </button>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setFrom((f) => f + 3)}>
          Higher x
        </button>
      </div>
    </details>
  );
}
