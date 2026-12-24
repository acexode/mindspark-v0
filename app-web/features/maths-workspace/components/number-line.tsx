import { tidy } from "@/lib/domain/board/graphs/ticks";
import { numberLine } from "@/lib/domain/maths-workspace/number-line";
import type { Span } from "@/lib/domain/maths-workspace/spans";

const [W, H, SIDE, Y] = [460, 84, 26, 38];

/** The answer to an inequality as an exam wants it drawn: an open circle leaves the end out, a filled one keeps it. */
export function NumberLine({ spans }: { spans: Span[] }) {
  const line = numberLine(spans);
  const px = (n: number) => SIDE + ((n - line.from) / (line.to - line.from)) * (W - 2 * SIDE);
  const crowded = (n: number) => line.ends.some((e) => Math.abs(px(e.at) - px(n)) < 24);
  return (
    <figure className="mw-numline">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={line.words}>
        <path className="mw-numline__axis" d={`M8 ${Y}H${W - 8}M15 ${Y - 5}L8 ${Y}l7 5M${W - 15} ${Y - 5}l7 5l-7 5`} />
        {line.marks.map((n) => (
          <g key={n}>
            <line className="mw-numline__mark" x1={px(n)} x2={px(n)} y1={Y - 5} y2={Y + 5} />
            {!crowded(n) && (
              <text x={px(n)} y={Y + 28}>
                {tidy(n)}
              </text>
            )}
          </g>
        ))}
        {line.spans.map((s, i) => {
          const [a, b] = [s.from === null ? 10 : px(s.from), s.to === null ? W - 10 : px(s.to)];
          const [start, end] = s.from === null ? [b, a] : [a, b];
          return (
            <g key={i} className="mw-numline__span">
              <path pathLength={1} d={`M${start} ${Y}H${end}`} />
              {s.from === null && <path className="mw-numline__arrow" d={`M19 ${Y - 8}L9 ${Y}l10 8`} />}
              {s.to === null && <path className="mw-numline__arrow" d={`M${W - 19} ${Y - 8}l10 8l-10 8`} />}
            </g>
          );
        })}
        {line.ends.map((e) => (
          <g key={e.at} className="mw-numline__end" data-filled={e.filled || undefined}>
            <circle cx={px(e.at)} cy={Y} r={7} />
            <text x={px(e.at)} y={Y + 28}>
              {e.label}
            </text>
          </g>
        ))}
      </svg>
      <figcaption>
        {line.ends.some((e) => !e.filled) && <span>Open circle: that number is left out. </span>}
        {line.ends.some((e) => e.filled) && <span>Filled circle: that number counts.</span>}
      </figcaption>
    </figure>
  );
}
