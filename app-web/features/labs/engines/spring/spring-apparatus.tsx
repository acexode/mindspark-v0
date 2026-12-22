"use client";

import type { PointerEventHandler, Ref } from "react";

/** The rule's zero on the drawing, and its scale. */
export const RULE = { x: 268, top: 44, cm: 50 } as const;
export const PX_PER_CM = 7.6;
export const yOf = (cm: number) => RULE.top + cm * PX_PER_CM;

const SPRING_X = 190;
const HOOK_Y = 34;
const BENCH = 470;

interface Props {
  ref?: Ref<SVGSVGElement>;
  /** Where the pointer is now, cm on the rule. */
  pointer: number;
  /** Eye level, cm on the rule. */
  eye: number;
  /** Slotted masses on the hanger. */
  masses: number;
  onGripEye: PointerEventHandler<SVGGElement>;
  onPointerMove: PointerEventHandler<SVGSVGElement>;
  onPointerUp: PointerEventHandler<SVGSVGElement>;
}

/** The spring on its stand, the hanger with its slotted masses, the metre rule with a mirror strip, and the student's eye. */
export function SpringApparatus({ ref, pointer, eye, masses, onGripEye, onPointerMove, onPointerUp }: Props) {
  const y = yOf(pointer);
  return (
    <svg ref={ref} viewBox="0 0 400 494" className="lab-svg spr-scene" aria-hidden="true" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <defs>
        <linearGradient id="spr-brass" x1="0" x2="1">
          <stop offset="0" stopColor="var(--lab-brass-dark)" />
          <stop offset=".3" stopColor="var(--lab-brass)" />
          <stop offset=".45" stopColor="var(--chem-shine)" stopOpacity=".9" />
          <stop offset=".62" stopColor="var(--lab-brass)" />
          <stop offset="1" stopColor="var(--lab-brass-dark)" />
        </linearGradient>
        <linearGradient id="spr-rod" x1="0" x2="1">
          <stop offset="0" style={{ stopColor: "var(--lab-metal-dark)" }} />
          <stop offset=".45" style={{ stopColor: "var(--lab-metal-light)" }} />
          <stop offset="1" style={{ stopColor: "var(--lab-metal-dark)" }} />
        </linearGradient>
      </defs>
      <rect x="0" y={BENCH} width="400" height="24" className="lab-bench-top" />
      <line x1="0" y1={BENCH} x2="400" y2={BENCH} className="lab-bench-edge" />
      <rect x="26" y={BENCH - 15} width="130" height="15" rx="4" className="lab-metal-dark" />
      <rect x="58" y="8" width="10" height={BENCH - 20} rx="2" fill="url(#spr-rod)" />
      <rect x="51" y="14" width="24" height="22" rx="4" className="lab-metal-dark" />
      <rect x="72" y="20" width="124" height="9" rx="4.5" fill="url(#spr-rod)" />

      <Spring bottom={y - 26} />
      <g transform={`translate(${SPRING_X} ${y})`}>
        {/* Hook, card pointer, hanger and masses */}
        <path d="M0 -26 V0" className="spr-wire" />
        <path d={`M-8 -4 H${RULE.x - SPRING_X - 22} L${RULE.x - SPRING_X - 4} 0 L${RULE.x - SPRING_X - 22} 4 H-8 Z`} className="spr-pointer" />
        <path d="M0 4 V74" className="spr-wire" />
        <rect x="-24" y="72" width="48" height="8" rx="2" fill="url(#spr-brass)" className="spr-mass" />
        {Array.from({ length: masses }, (_, i) => (
          <g key={i} transform={`translate(0 ${72 - (i + 1) * 6.4})`}>
            <rect x="-24" y="0" width="48" height="6.4" rx="1.6" fill="url(#spr-brass)" className="spr-mass" />
            <rect x="-1.8" y="0" width="3.6" height="6.4" className="spr-slot" />
          </g>
        ))}
      </g>

      {/* Metre rule with a strip of mirror down its edge */}
      <rect x={RULE.x} y={RULE.top - 8} width="44" height={RULE.cm * PX_PER_CM + 16} rx="2" className="lab-rule" />
      <rect x={RULE.x + 1} y={RULE.top - 7} width="7" height={RULE.cm * PX_PER_CM + 14} className="spr-mirror" />
      <g className="lab-rule-ticks">
        {Array.from({ length: RULE.cm * 2 + 1 }, (_, i) => (
          <line key={i} x1={RULE.x + 8} x2={RULE.x + (i % 20 === 0 ? 24 : i % 10 === 0 ? 20 : i % 2 === 0 ? 16 : 12)} y1={yOf(i / 2)} y2={yOf(i / 2)} />
        ))}
      </g>
      <g className="lab-rule-labels spr-rule-labels">
        {Array.from({ length: RULE.cm / 5 + 1 }, (_, i) => (
          <text key={i} x={RULE.x + 41} y={yOf(i * 5) + 4} textAnchor="end">{i * 5}</text>
        ))}
      </g>

      {/* The eye and its line of sight through the pointer's tip */}
      <g className="spr-eye" onPointerDown={onGripEye}>
        <line x1="352" y1={yOf(eye)} x2={RULE.x - 4} y2={y} className="spr-sight" />
        <g transform={`translate(366 ${yOf(eye)})`}>
          <rect x="-22" y="-24" width="50" height="48" fill="transparent" />
          <path d="M-18 0 Q0 -17 18 0 Q0 17 -18 0 Z" className="spr-eye__white" />
          <circle cx="-5" cy="0" r="7" className="spr-eye__iris" />
          <circle cx="-6.5" cy="0" r="3" className="spr-eye__pupil" />
        </g>
      </g>
    </svg>
  );
}

/** The coils: the far side of each turn thin and dark, the near side thick and bright. */
function Spring({ bottom }: { bottom: number }) {
  const turns = 15;
  const top = HOOK_Y + 12;
  const pitch = (bottom - 8 - top) / turns;
  const w = 15;
  return (
    <g className="spr-coil">
      <path d={`M${SPRING_X} 26 V${top - 4} Q${SPRING_X} ${top} ${SPRING_X - w} ${top}`} className="spr-wire" />
      {Array.from({ length: turns }, (_, i) => {
        const y = top + i * pitch;
        return <path key={`b${i}`} d={`M${SPRING_X + w} ${y + pitch * 0.5} C${SPRING_X + w} ${y + pitch * 0.85} ${SPRING_X - w} ${y + pitch * 0.65} ${SPRING_X - w} ${y + pitch}`} className="spr-coil__back" />;
      })}
      {Array.from({ length: turns }, (_, i) => {
        const y = top + i * pitch;
        const d = `M${SPRING_X - w} ${y} C${SPRING_X - w} ${y + pitch * 0.35} ${SPRING_X + w} ${y + pitch * 0.15} ${SPRING_X + w} ${y + pitch * 0.5}`;
        return (
          <g key={`f${i}`}>
            <path d={d} className="spr-coil__front" />
            <path d={d} className="spr-coil__light" />
          </g>
        );
      })}
      <path d={`M${SPRING_X - w} ${bottom - 8} Q${SPRING_X} ${bottom - 8} ${SPRING_X} ${bottom}`} className="spr-wire" />
    </g>
  );
}
