"use client";

import type { PointerEventHandler, Ref } from "react";
import { imageDistance, magnification, type OpticsBench } from "@/lib/domain/simulations/optics/model";

/** The drawing's scale along the bench, and the height of the principal axis. */
export const PX_PER_CM = 4.8;
export const AXIS = 118;
const LEFT = 42;
const RULE_CM = 120;
export const RIGHT = LEFT + RULE_CM * PX_PER_CM;
const RULE_Y = 226;
/** Heights are drawn three times life size, or a 2 cm object would be lost on a metre-long bench. */
const TALL = 14;

export type Grip = "element" | "screen";

/** Where things stand on the drawing. A lens moves away from a fixed lamp; a mirror stays put and the lamp moves. */
export function places(bench: Pick<OpticsBench, "element">, u: number, v: number) {
  if (bench.element === "lens") return { lamp: LEFT, element: LEFT + u * PX_PER_CM, screen: LEFT + (u + v) * PX_PER_CM };
  return { lamp: RIGHT - u * PX_PER_CM, element: RIGHT, screen: RIGHT - v * PX_PER_CM };
}

interface Props {
  ref?: Ref<SVGSVGElement>;
  bench: OpticsBench;
  u: number;
  v: number;
  rays: boolean;
  onGrip: (grip: Grip) => PointerEventHandler<SVGGElement>;
  onPointerMove: PointerEventHandler<SVGSVGElement>;
  onPointerUp: PointerEventHandler<SVGSVGElement>;
}

/** The bench from the side: lamp box with its lit arrow, lens or mirror in a holder, screen, and the metre rule below. */
export function OpticsApparatus({ ref, bench, u, v, rays, onGrip, onPointerMove, onPointerUp }: Props) {
  const at = places(bench, u, v);
  const mirror = bench.element === "mirror";
  const half = (bench.aperture / 2) * TALL * 1.3;
  const tip = AXIS - (bench.object / 2) * TALL;
  const screen = (
    <g className="opt-grip" onPointerDown={onGrip("screen")}>
      <g transform={`translate(${at.screen} 0)`}>
        <rect x="-16" y="40" width="32" height="220" fill="transparent" />
        <path d="M-3 52 H4 V186 H-3 Z" className="opt-screen" />
        <path d="M-3 52 L-9 58 V192 L-3 186 Z" className="opt-screen opt-screen--side" />
        <Foot />
        <Pointer y={RULE_Y - 3} />
      </g>
    </g>
  );
  return (
    <svg ref={ref} viewBox="0 20 640 268" className="lab-svg opt-scene" aria-hidden="true" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <defs>
        <linearGradient id="opt-lens" x1="0" x2="1">
          <stop offset="0" stopColor="var(--opt-glass-edge)" stopOpacity=".75" />
          <stop offset=".5" stopColor="var(--opt-glass)" stopOpacity=".35" />
          <stop offset="1" stopColor="var(--opt-glass-edge)" stopOpacity=".75" />
        </linearGradient>
        <linearGradient id="opt-beam" gradientUnits="userSpaceOnUse" x1={at.lamp} x2={at.element} y1="0" y2="0">
          <stop offset="0" stopColor="var(--opt-light)" stopOpacity=".55" />
          <stop offset="1" stopColor="var(--opt-light)" stopOpacity=".14" />
        </linearGradient>
      </defs>
      <rect x="0" y="264" width="640" height="24" className="lab-bench-top" />
      <line x1="0" y1="264" x2="640" y2="264" className="lab-bench-edge" />
      <Rule flip={mirror} />

      <line x1={LEFT} y1={AXIS} x2={RIGHT} y2={AXIS} className="opt-axis" />
      {/* A mirror's screen stands behind the lamp's light, so the light can get past */}
      {mirror && screen}
      <path d={`M${at.lamp} ${tip} L${at.element} ${AXIS - half} V${AXIS + half} L${at.lamp} ${AXIS + (bench.object / 2) * TALL} Z`} fill="url(#opt-beam)" />
      {rays && <Rays bench={bench} at={at} u={u} v={v} />}

      {!mirror && screen}
      {mirror ? (
        <g transform={`translate(${at.element} 0)`}>
          <path d={`M-6 ${AXIS - half} Q8 ${AXIS} -6 ${AXIS + half} L4 ${AXIS + half} Q18 ${AXIS} 4 ${AXIS - half} Z`} className="opt-mirror" />
          <path d={`M-6 ${AXIS - half} Q8 ${AXIS} -6 ${AXIS + half}`} className="opt-mirror__face" />
          <Foot from={AXIS + half} />
        </g>
      ) : (
        <g className="opt-grip" onPointerDown={onGrip("element")} transform={`translate(${at.element} 0)`}>
          <rect x="-18" y={AXIS - half - 10} width="36" height="190" fill="transparent" />
          <path d={`M0 ${AXIS - half} Q17 ${AXIS} 0 ${AXIS + half} Q-17 ${AXIS} 0 ${AXIS - half} Z`} fill="url(#opt-lens)" className="opt-lens" />
          <path d={`M-3.5 ${AXIS - half + 13} Q-8.5 ${AXIS} -3.5 ${AXIS + half - 13}`} className="salt-tube__shine salt-tube__shine--thin" />
          <Foot from={AXIS + half} />
          <Pointer y={RULE_Y - 3} />
        </g>
      )}

      {/* Lamp box with the lit arrow cut in its face */}
      <g className={mirror ? "opt-grip" : undefined} onPointerDown={mirror ? onGrip("element") : undefined} transform={`translate(${at.lamp} 0)`}>
        <rect x="-38" y="84" width="36" height="68" rx="4" className="opt-lamp" />
        <circle cx="-22" cy={AXIS} r="8" className="opt-bulb" />
        <circle cx="-22" cy={AXIS} r="14" className="opt-glow" />
        <rect x="-4" y={tip} width="4" height={bench.object * TALL} className="opt-slit" />
        <Foot from={152} x={-20} />
        <path d={`M0 ${RULE_Y - 22} V${RULE_Y - 2}`} className="lab-guide" />
        {mirror && <Pointer y={RULE_Y - 3} />}
      </g>
    </svg>
  );
}

function Foot({ from = 186, x = 0 }: { from?: number; x?: number }) {
  return (
    <>
      <rect x={x - 2.5} y={from} width="5" height={254 - from} className="salt-steel" />
      <path d={`M${x - 15} 264 L${x - 10} 254 H${x + 10} L${x + 15} 264 Z`} className="salt-steel salt-steel--base" />
    </>
  );
}

function Pointer({ y }: { y: number }) {
  return <path d={`M0 ${y} l-6 -9 h12 z`} className="opt-pointer" />;
}

/** A metre rule and a fifth, zero at the lamp for a lens and at the mirror for a mirror. */
function Rule({ flip }: { flip: boolean }) {
  const x = (cm: number) => (flip ? RIGHT - cm * PX_PER_CM : LEFT + cm * PX_PER_CM);
  return (
    <g>
      <rect x={LEFT - 6} y={RULE_Y} width={RIGHT - LEFT + 12} height="25" rx="2" className="lab-rule" />
      <g className="lab-rule-ticks">
        {Array.from({ length: RULE_CM + 1 }, (_, cm) => (
          <line key={cm} x1={x(cm)} x2={x(cm)} y1={RULE_Y} y2={RULE_Y + (cm % 10 === 0 ? 10 : cm % 5 === 0 ? 7 : 4)} />
        ))}
      </g>
      <g className="lab-rule-labels opt-rule-labels">
        {Array.from({ length: RULE_CM / 10 + 1 }, (_, i) => (
          <text key={i} x={x(i * 10)} y={RULE_Y + 21} textAnchor="middle">{i * 10}</text>
        ))}
      </g>
    </g>
  );
}

/**
 * Two rays from the tip of the arrow, drawn only as far as the screen: the one through the middle, and the one that
 * goes in parallel to the axis and out through the focus. When they land on one spot the image is sharp.
 */
function Rays({ bench, at, u, v }: { bench: OpticsBench; at: ReturnType<typeof places>; u: number; v: number }) {
  const h = (bench.object / 2) * TALL;
  const image = imageDistance(u, bench.focal);
  // Where the image of the tip falls: v and height; with no real image the parallel ray still leaves through the focus.
  const slope = image ? (magnification(u, image) * h + h) / image : h / bench.focal;
  const end = (rate: number, start: number) => AXIS + Math.max(-90, Math.min(90, start + rate * v));
  const parallel = end(slope, -h);
  const middle = end(h / u, 0);
  return (
    <g className="opt-rays">
      <path d={`M${at.lamp} ${AXIS - h} H${at.element} L${at.screen} ${parallel}`} />
      <path d={`M${at.lamp} ${AXIS - h} L${at.element} ${AXIS} L${at.screen} ${middle}`} />
      <circle cx={at.screen} cy={parallel} r="3" />
      <circle cx={at.screen} cy={middle} r="3" />
    </g>
  );
}
