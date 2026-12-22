"use client";

import type { PointerEventHandler, Ref } from "react";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import { roundTo } from "@/lib/domain/simulations/random";
import { formatValue } from "../use-lab-motion";

/** Where the thread leaves the split cork, and the drawing scale: 300 px to the metre. */
export const PIVOT = { x: 173, y: 58 } as const;
export const PX_PER_M = 300;
const RULE_X = 262;

/** A brass ball's radius on the drawing: it goes as the cube root of the mass, 12 px at 50 g. */
export function bobRadius(grams: number): number {
  return 12 * Math.cbrt(grams / 50);
}

interface Props {
  ref?: Ref<SVGSVGElement>;
  length: number;
  /** Mass of the bob, grams: a heavier brass bob is a bigger one. */
  mass: number;
  /** Swing angle in degrees, positive to the right. */
  angle: number;
  range: RangeSetting;
  draggable: boolean;
  onPointerDown: PointerEventHandler<SVGGElement>;
  onPointerMove: PointerEventHandler<SVGGElement>;
  onPointerUp: PointerEventHandler<SVGGElement>;
}

/** Retort stand, clamp, split cork, thread and bob, with a metre rule and a protractor, drawn to scale. */
export function PendulumApparatus({ ref, length, mass, angle, range, draggable, onPointerDown, onPointerMove, onPointerUp }: Props) {
  const bobY = PIVOT.y + length * PX_PER_M;
  const r = bobRadius(mass);
  const maxCm = Math.round(range.max * 100);
  return (
    <svg ref={ref} viewBox="0 0 340 470" className="lab-svg" aria-hidden="true">
      <defs>
        <linearGradient id="pd-rod" x1="0" x2="1">
          <stop offset="0" style={{ stopColor: "var(--lab-metal-dark)" }} />
          <stop offset=".45" style={{ stopColor: "var(--lab-metal-light)" }} />
          <stop offset="1" style={{ stopColor: "var(--lab-metal-dark)" }} />
        </linearGradient>
        <radialGradient id="pd-bob" cx=".35" cy=".35" r=".75">
          <stop offset="0" style={{ stopColor: "var(--lab-metal-light)" }} />
          <stop offset=".55" style={{ stopColor: "var(--lab-brass)" }} />
          <stop offset="1" style={{ stopColor: "var(--lab-brass-dark)" }} />
        </radialGradient>
      </defs>

      {/* Bench top */}
      <rect x="0" y="448" width="340" height="22" className="lab-bench-top" />
      <line x1="0" y1="448" x2="340" y2="448" className="lab-bench-edge" />

      {/* Retort stand: base, rod, boss and clamp arm */}
      <rect x="18" y="432" width="120" height="16" rx="4" className="lab-metal-dark" />
      <rect x="44" y="20" width="9" height="414" rx="2" fill="url(#pd-rod)" />
      <rect x="37" y="40" width="23" height="20" rx="4" className="lab-metal-dark" />
      <rect x="58" y="46" width="108" height="8" rx="4" fill="url(#pd-rod)" />

      {/* Split cork gripping the thread */}
      <path d="M160 36 h11 v24 h-11 z" className="lab-cork" />
      <path d="M175 36 h11 v24 h-11 z" className="lab-cork" />

      {/* Protractor behind the pivot: ±20°, ticks every 5° */}
      <g className="lab-protractor">
        <path d={arc(PIVOT.x, PIVOT.y, 54, -20, 20)} fill="none" />
        {[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((d) => {
          const [x1, y1] = polar(PIVOT.x, PIVOT.y, 54, d);
          const [x2, y2] = polar(PIVOT.x, PIVOT.y, d % 10 === 0 ? 46 : 49, d);
          return <line key={d} x1={x1} y1={y1} x2={x2} y2={y2} />;
        })}
      </g>

      {/* Metre rule, zero at the point of suspension */}
      <rect x={RULE_X} y={PIVOT.y - 6} width="26" height={maxCm * 3 + 12} rx="2" className="lab-rule" />
      <g className="lab-rule-ticks">
        {Array.from({ length: maxCm + 1 }, (_, cm) => (
          <line key={cm} x1={RULE_X} y1={PIVOT.y + cm * 3} x2={RULE_X + (cm % 10 === 0 ? 11 : cm % 5 === 0 ? 7 : 4)} y2={PIVOT.y + cm * 3} />
        ))}
      </g>
      <g className="lab-rule-labels">
        {Array.from({ length: Math.floor(maxCm / 10) + 1 }, (_, i) => (
          <text key={i} x={RULE_X + 24} y={PIVOT.y + i * 30 + 3} textAnchor="end">
            {i * 10}
          </text>
        ))}
      </g>
      <line x1={PIVOT.x + 14} y1={PIVOT.y} x2={RULE_X} y2={PIVOT.y} className="lab-guide" />

      {/* Length marker at the centre of the bob */}
      <g className="lab-marker" transform={`translate(0 ${bobY})`}>
        <line x1={PIVOT.x + 18} y1="0" x2={RULE_X - 2} y2="0" className="lab-guide" />
        <path d={`M${RULE_X - 2} 0 l-7 -5 v10 z`} />
        <rect x={RULE_X - 66} y="-22" width="58" height="17" rx="8.5" className="lab-marker__pill" />
        <text x={RULE_X - 37} y="-10" textAnchor="middle" className="lab-marker__text">
          {formatValue(length, 2)} m
        </text>
      </g>

      {/* Thread and bob, swinging about the pivot */}
      <g
        transform={`rotate(${-angle} ${PIVOT.x} ${PIVOT.y})`}
        className="lab-bob"
        data-draggable={draggable || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <line x1={PIVOT.x} y1={PIVOT.y} x2={PIVOT.x} y2={bobY - r} className="lab-thread" />
        <circle cx={PIVOT.x} cy={bobY - r - 1} r="2" className="lab-metal-dark" />
        <circle cx={PIVOT.x} cy={bobY} r="22" fill="transparent" />
        <circle cx={PIVOT.x} cy={bobY} r={r} fill="url(#pd-bob)" className="lab-bob__ball" />
      </g>
      <circle cx={PIVOT.x} cy={PIVOT.y} r="2.5" className="lab-pivot" />
    </svg>
  );
}

/** A point at `deg` degrees from straight down. */
function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  // Two decimals: sines can differ in the last digit between the server and the browser.
  return [roundTo(cx + r * Math.sin(rad), 2), roundTo(cy + r * Math.cos(rad), 2)];
}

function arc(cx: number, cy: number, r: number, from: number, to: number): string {
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, to);
  return `M${x1} ${y1} A${r} ${r} 0 0 0 ${x2} ${y2}`;
}
