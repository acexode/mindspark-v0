"use client";

import type { PointerEventHandler, Ref } from "react";
import { PIVOT_MARK } from "@/lib/domain/simulations/moments/model";

export const PIVOT = { x: 380, y: 122 } as const;
export const PX_PER_CM = 6.4;
const BENCH = 344;
const THREAD = 74;
/** The rule stands on edge, this thick on the drawing, its lower edge on the knife. */
const THICK = 24;

interface Props {
  ref?: Ref<SVGSVGElement>;
  /** Degrees, right-hand end down. */
  tilt: number;
  mark: number;
  mass: number;
  objectMark: number;
  onGrip: PointerEventHandler<SVGGElement>;
  onPointerMove: PointerEventHandler<SVGSVGElement>;
  onPointerUp: PointerEventHandler<SVGSVGElement>;
}

/** The metre rule on its knife edge, with the stone on one side, the known mass on the other, and a level mark at the end. */
export function RuleApparatus({ ref, tilt, mark, mass, objectMark, onGrip, onPointerMove, onPointerUp }: Props) {
  const rad = (tilt * Math.PI) / 180;
  /** Where a thread leaves the lower edge of the tilted rule. */
  const hang = (cm: number) => ({ x: PIVOT.x + (cm - PIVOT_MARK) * PX_PER_CM * Math.cos(rad), y: PIVOT.y + (cm - PIVOT_MARK) * PX_PER_CM * Math.sin(rad) });
  const stone = hang(objectMark);
  const known = hang(mark);
  const size = 0.62 + 0.38 * Math.cbrt(mass / 100);
  return (
    <svg ref={ref} viewBox="0 0 760 368" className="lab-svg mom-scene" aria-hidden="true" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <defs>
        <linearGradient id="mom-brass" x1="0" x2="1">
          <stop offset="0" stopColor="var(--lab-brass-dark)" />
          <stop offset=".3" stopColor="var(--lab-brass)" />
          <stop offset=".44" stopColor="var(--chem-shine)" stopOpacity=".9" />
          <stop offset=".62" stopColor="var(--lab-brass)" />
          <stop offset="1" stopColor="var(--lab-brass-dark)" />
        </linearGradient>
        <linearGradient id="mom-block" x1="0" x2="1">
          <stop offset="0" stopColor="var(--chem-wood)" />
          <stop offset="1" stopColor="var(--chem-wood-dark)" />
        </linearGradient>
        <linearGradient id="mom-steel" x1="0" x2="1">
          <stop offset="0" stopColor="var(--lab-metal-light)" />
          <stop offset="1" stopColor="var(--lab-metal-dark)" />
        </linearGradient>
        <radialGradient id="mom-stone" cx=".35" cy=".28" r=".85">
          <stop offset="0" stopColor="var(--mom-stone-light)" />
          <stop offset=".6" stopColor="var(--mom-stone)" />
          <stop offset="1" stopColor="var(--mom-stone-dark)" />
        </radialGradient>
      </defs>
      <rect x="0" y={BENCH} width="760" height="24" className="lab-bench-top" />
      <line x1="0" y1={BENCH} x2="760" y2={BENCH} className="lab-bench-edge" />

      {/* Two blocks of wood with the knife edge on top */}
      <rect x={PIVOT.x - 46} y="252" width="92" height={BENCH - 252} rx="3" fill="url(#mom-block)" className="brg-board" />
      <rect x={PIVOT.x - 36} y="150" width="72" height="102" rx="3" fill="url(#mom-block)" className="brg-board" />
      <path d={`M${PIVOT.x - 34} 182 q34 -6 68 1 M${PIVOT.x - 34} 214 q34 5 68 -1 M${PIVOT.x - 44} 288 q44 -7 88 1 M${PIVOT.x - 44} 318 q44 5 88 -2`} className="brg-grain" />
      <path d={`M${PIVOT.x} ${PIVOT.y} L${PIVOT.x + 17} 150 H${PIVOT.x - 17} Z`} fill="url(#mom-steel)" className="mom-knife" />

      {/* The level mark: a card on a small stand beside the end of the rule */}
      <rect x="722" y="62" width="6" height={BENCH - 62} fill="url(#mom-steel)" />
      <rect x="706" y={BENCH - 8} width="38" height="8" rx="2" className="lab-metal-dark" />
      <rect x="712" y={PIVOT.y - THICK / 2 - 34} width="26" height="68" rx="2" className="mom-card" />
      <path d={`M712 ${PIVOT.y - THICK / 2} h26`} className="mom-level" />

      <g transform={`rotate(${tilt} ${PIVOT.x} ${PIVOT.y})`}>
        <rect x={PIVOT.x - 50 * PX_PER_CM} y={PIVOT.y - THICK} width={100 * PX_PER_CM} height={THICK} rx="1.5" className="lab-rule" />
        <g className="lab-rule-ticks">
          {Array.from({ length: 101 }, (_, i) => (
            <line key={i} x1={PIVOT.x + (i - 50) * PX_PER_CM} x2={PIVOT.x + (i - 50) * PX_PER_CM} y1={PIVOT.y} y2={PIVOT.y - (i % 10 === 0 ? 10 : i % 5 === 0 ? 7.5 : 4.5)} />
          ))}
        </g>
        {[objectMark, mark].map((cm, i) => (
          <rect key={i} x={PIVOT.x + (cm - 50) * PX_PER_CM - 1.2} y={PIVOT.y - THICK - 1} width="2.4" height={THICK + 2} rx="1.2" className="mom-loop" />
        ))}
        <g className="lab-rule-labels opt-rule-labels">
          {Array.from({ length: 9 }, (_, i) => (i + 1) * 10).map((cm) => (
            <text key={cm} x={PIVOT.x + (cm - 50) * PX_PER_CM} y={PIVOT.y - 12.5} textAnchor="middle">{cm}</text>
          ))}
        </g>
      </g>

      <g transform={`translate(${stone.x} ${stone.y})`}>
        <path d={`M0 0 V${THREAD + 6}`} className="lab-thread" />
        <path d={`M-4 ${THREAD - 2} Q-20 ${THREAD + 1} -23 ${THREAD + 17} Q-27 ${THREAD + 34} -12 ${THREAD + 42} Q4 ${THREAD + 49} 18 ${THREAD + 40} Q28 ${THREAD + 30} 23 ${THREAD + 14} Q16 ${THREAD - 3} -4 ${THREAD - 2} Z`} fill="url(#mom-stone)" className="mom-stone" />
        <path d={`M-9 ${THREAD} Q0 ${THREAD + 22} -4 ${THREAD + 45} M9 ${THREAD} Q3 ${THREAD + 20} 8 ${THREAD + 45}`} className="lab-thread" />
        <text x="0" y={THREAD + 70} textAnchor="middle" className="lab-label--strong mom-label"><tspan fontStyle="italic">M</tspan></text>
      </g>

      <g className="opt-grip" transform={`translate(${known.x} ${known.y})`} onPointerDown={onGrip}>
        <rect x="-30" y="-34" width="60" height="180" fill="transparent" />
        <path d={`M0 0 V${THREAD - 8}`} className="lab-thread" />
        <path d={`M0 ${THREAD - 10} a5 5 0 1 1 -4 8 M0 ${THREAD} V${THREAD + 8}`} className="mom-hook" />
        <g transform={`translate(0 ${THREAD + 6}) scale(${size})`}>
          <path d="M-6 0 H6 V7 H-6 Z" fill="url(#mom-brass)" className="spr-mass" />
          <rect x="-24" y="6" width="48" height="42" rx="4" fill="url(#mom-brass)" className="spr-mass" />
        </g>
        <text x="0" y={THREAD + 6 + 48 * size + 20} textAnchor="middle" className="lab-label--strong mom-label">{mass} g</text>
      </g>
    </svg>
  );
}
