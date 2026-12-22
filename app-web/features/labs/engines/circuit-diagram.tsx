"use client";

import type { PointerEventHandler, Ref } from "react";
import type { Arrangement } from "@/lib/domain/simulations/dc-circuit/model";
import { CircuitLoad } from "./circuit-load";

/** The rheostat's track on the drawing: the slider's contact runs from top (0 Ω in use) to bottom (all of it). */
export const RHEOSTAT = { x: 470, top: 108, bottom: 196 } as const;

interface Props {
  ref?: Ref<SVGSVGElement>;
  closed: boolean;
  /** The supply, volts. */
  emf: number;
  arrangement: Arrangement;
  /** The resistors under test in ohms, smallest first. */
  resistors: number[];
  /** 0–1 along the rheostat. */
  fraction: number;
  /** Seconds for the moving charge dots to go round once; null hides them. */
  flowSeconds: number | null;
  onPointerDown: PointerEventHandler<SVGGElement>;
  onPointerMove: PointerEventHandler<SVGGElement>;
  onPointerUp: PointerEventHandler<SVGGElement>;
}

/**
 * The circuit as a practical sheet draws it: the cells and a key along the top, the rheostat down the right, the
 * ammeter and the resistors under test along the bottom, the voltmeter across them.
 */
export function CircuitDiagram({ ref, closed, emf, arrangement, resistors, fraction, flowSeconds, onPointerDown, onPointerMove, onPointerUp }: Props) {
  const sliderY = RHEOSTAT.top + fraction * (RHEOSTAT.bottom - RHEOSTAT.top);
  // Current enters the top of the track and leaves by the slider; the track below the slider carries none.
  const loop = `M${RHEOSTAT.x} ${RHEOSTAT.top} V60 H60 V250 H505 V${sliderY} H${RHEOSTAT.x + 14}`;
  return (
    <svg ref={ref} viewBox="0 0 540 346" className="lab-svg lab-svg--circuit" aria-hidden="true">
      {/* Wires (gaps are covered by the components drawn over them) */}
      <path d={loop} className="lab-wire" />
      {flowSeconds !== null && <path d={loop} className="lab-current" style={{ animationDuration: `${flowSeconds}s` }} />}

      <Supply emf={emf} />

      {/* The key */}
      <g className="lab-part">
        <rect x="318" y="36" width="64" height="40" className="lab-gap" />
        <circle cx="326" cy="60" r="4.5" className="lab-terminal" />
        <circle cx="374" cy="60" r="4.5" className="lab-terminal" />
        <line x1="326" y1="60" x2="372" y2="60" className="lab-key" style={{ transform: `rotate(${closed ? 0 : -28}deg)`, transformOrigin: "326px 60px" }} />
        <text x="350" y="32" textAnchor="middle" className="lab-label">Key {closed ? "closed" : "open"}</text>
      </g>

      {/* Rheostat with its sliding contact */}
      <g
        className="lab-part lab-rheostat"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <rect x={RHEOSTAT.x - 30} y={RHEOSTAT.top - 14} width="80" height={RHEOSTAT.bottom - RHEOSTAT.top + 28} fill="transparent" />
        <rect x={RHEOSTAT.x - 9} y={RHEOSTAT.top} width="18" height={RHEOSTAT.bottom - RHEOSTAT.top} rx="2" className="lab-resistor" />
        {Array.from({ length: 11 }, (_, i) => (
          <line key={i} x1={RHEOSTAT.x - 9} y1={RHEOSTAT.top + 4 + i * 8} x2={RHEOSTAT.x + 9} y2={RHEOSTAT.top + 8 + i * 8} className="lab-coil" />
        ))}
        <path d={`M${RHEOSTAT.x + 12} ${sliderY} l9 -6 v12 z`} className="lab-slider-tip" />
        <rect x={RHEOSTAT.x + 27} y={sliderY - 9} width="16" height="18" rx="4" className="lab-slider-knob" />
        <text x={RHEOSTAT.x - 18} y={(RHEOSTAT.top + RHEOSTAT.bottom) / 2} textAnchor="end" className="lab-label">Rheostat</text>
      </g>

      {/* Ammeter in series */}
      <g className="lab-part">
        <circle cx="380" cy="250" r="19" className="lab-meter-symbol" />
        <text x="380" y="256" textAnchor="middle" className="lab-meter-letter">A</text>
      </g>

      <CircuitLoad arrangement={arrangement} resistors={resistors} flowSeconds={flowSeconds} />
    </svg>
  );
}

/** The supply as cells in a row, one for every 1.5 V; a battery of more than four is drawn broken, as a symbol is. */
function Supply({ emf }: { emf: number }) {
  const cells = Math.round(emf / 1.5);
  const whole = cells >= 1 && cells <= 4 && Math.abs(cells * 1.5 - emf) < 1e-6;
  const drawn = whole ? cells : 2;
  const gap = 34;
  const x0 = 165 - (drawn * gap - 20) / 2;
  const text = `${emf.toFixed(1)} V`;
  return (
    <g className="lab-part">
      <rect x={x0 - 8} y="40" width={drawn * gap - 4} height="40" className="lab-gap" />
      {Array.from({ length: drawn }, (_, i) => (
        <g key={i}>
          <line x1={x0 + i * gap} y1="42" x2={x0 + i * gap} y2="78" className="lab-plate" />
          <line x1={x0 + i * gap + 14} y1="50" x2={x0 + i * gap + 14} y2="70" className="lab-plate lab-plate--thick" />
          {i < drawn - 1 && <line x1={x0 + i * gap + 14} y1="60" x2={x0 + (i + 1) * gap} y2="60" className="lab-wire" strokeDasharray={whole ? undefined : "3 4"} />}
        </g>
      ))}
      <path d={`M${x0 - 8} 60 H${x0} M${x0 + drawn * gap - 20} 60 H${x0 + drawn * gap - 12}`} className="lab-wire" />
      <text x="165" y="32" textAnchor="middle" className="lab-label">{whole ? `${cells === 1 ? "Cell" : "Cells"}, ${text}` : `Battery, ${text}`}</text>
    </g>
  );
}
