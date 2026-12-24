"use client";

import type { PointerEventHandler, Ref } from "react";
import { PROTECTIVE_OHMS } from "@/lib/domain/simulations/metre-bridge/model";
import { GalvanometerFace } from "./galvanometer";

/** The wire on the drawing: its zero, its scale and its height. */
export const WIRE = { x: 60, y: 286, perCm: 6.4 } as const;
export const xOf = (cm: number) => WIRE.x + cm * WIRE.perCm;

interface Props {
  ref?: Ref<SVGSVGElement>;
  known: number;
  jockey: number;
  /** The jockey is pressed on the wire, not being moved. */
  touching: boolean;
  divisions: number;
  isProtected: boolean;
  onGrip: PointerEventHandler<SVGGElement>;
  onPointerMove: PointerEventHandler<SVGSVGElement>;
  onPointerUp: PointerEventHandler<SVGSVGElement>;
}

/** The bridge on its board: copper strips, the two gaps, the wire over its rule, the galvanometer and the jockey on its lead. */
export function BridgeApparatus({ ref, known, jockey, touching, divisions, isProtected, onGrip, onPointerMove, onPointerUp }: Props) {
  const x = xOf(jockey);
  const lift = touching ? 0 : -9;
  return (
    <svg ref={ref} viewBox="0 0 760 400" className="lab-svg brg-scene" aria-hidden="true" onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      <defs>
        <linearGradient id="brg-board" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--chem-wood)" />
          <stop offset="1" stopColor="var(--chem-wood-dark)" />
        </linearGradient>
        <linearGradient id="brg-strip" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--brg-copper-light)" />
          <stop offset=".5" stopColor="var(--lab-copper)" />
          <stop offset="1" stopColor="var(--brg-copper-dark)" />
        </linearGradient>
        <linearGradient id="brg-strip-up" x1="0" x2="1">
          <stop offset="0" stopColor="var(--brg-copper-light)" />
          <stop offset=".5" stopColor="var(--lab-copper)" />
          <stop offset="1" stopColor="var(--brg-copper-dark)" />
        </linearGradient>
      </defs>

      {/* Supply: accumulator and key, joined to the two ends of the wire */}
      <path d="M52 296 V372 H300 M348 372 H430 M474 372 H708 V296" className="brg-lead" />
      <g transform="translate(300 354)">
        <rect width="48" height="34" rx="4" className="brg-cell" />
        <rect x="8" y="-6" width="8" height="7" rx="1.5" className="brg-post" />
        <rect x="32" y="-6" width="8" height="7" rx="1.5" className="brg-post" />
        <text x="24" y="22" textAnchor="middle" className="brg-cell__text">2 V</text>
      </g>
      <g transform="translate(430 372)">
        <circle r="4" className="brg-post" />
        <path d="M0 0 L42 -3" className="brg-key" />
        <circle cx="44" r="4" className="brg-post" />
      </g>

      {/* The board, its strips and the two gaps */}
      <rect x="26" y="142" width="708" height="186" rx="7" fill="url(#brg-board)" className="brg-board" />
      <path d="M40 200 Q220 194 390 201 T720 197 M40 236 Q260 242 430 235 T720 239" className="brg-grain" />
      <rect x="44" y="164" width="16" height="130" rx="2" fill="url(#brg-strip-up)" className="brg-strip" />
      <rect x="700" y="164" width="16" height="130" rx="2" fill="url(#brg-strip-up)" className="brg-strip" />
      <rect x="44" y="156" width="156" height="16" rx="2" fill="url(#brg-strip)" className="brg-strip" />
      <rect x="290" y="156" width="180" height="16" rx="2" fill="url(#brg-strip)" className="brg-strip" />
      <rect x="560" y="156" width="156" height="16" rx="2" fill="url(#brg-strip)" className="brg-strip" />

      {/* The rule under the wire */}
      <rect x={WIRE.x} y={WIRE.y + 3} width={100 * WIRE.perCm} height="32" className="lab-rule" />
      <g className="lab-rule-ticks">
        {Array.from({ length: 101 }, (_, i) => (
          <line key={i} x1={xOf(i)} x2={xOf(i)} y1={WIRE.y + 3} y2={WIRE.y + (i % 10 === 0 ? 17 : i % 5 === 0 ? 13 : 9)} />
        ))}
      </g>
      <g className="lab-rule-labels opt-rule-labels">
        {Array.from({ length: 9 }, (_, i) => (i + 1) * 10).map((cm) => (
          <text key={cm} x={xOf(cm)} y={WIRE.y + 30} textAnchor="middle">{cm}</text>
        ))}
      </g>
      <line x1={WIRE.x - 6} x2={xOf(100) + 6} y1={WIRE.y} y2={WIRE.y} className="brg-wire" />

      <ResistanceBox known={known} />
      <Coil />
      {[208, 282, 380, 478, 552].map((cx) => (
        <g key={cx} transform={`translate(${cx} 164)`}>
          <circle r="7.5" className="brg-post" />
          <circle r="3" className="brg-post__top" />
        </g>
      ))}
      {[52, 708].map((cx) => <circle key={cx} cx={cx} cy="292" r="6" className="brg-post" />)}

      {/* Galvanometer, from the middle strip through the protective resistor to the jockey */}
      <path d="M380 112 V158" className="brg-lead" />
      <Protective isProtected={isProtected} />
      <path d={`M692 44 C780 250 ${x + 90} ${222 + lift} ${x} ${WIRE.y - 60 + lift}`} className="brg-lead brg-lead--flex" />
      <g transform="translate(380 100) scale(.62)">
        <GalvanometerFace divisions={divisions} small />
      </g>

      <g className="opt-grip brg-jockey" onPointerDown={onGrip} style={{ transform: `translate(${x}px, ${WIRE.y + lift}px)` }}>
        <rect x="-26" y="-74" width="52" height="96" fill="transparent" />
        <path d="M-5 -20 H5 L1.4 0 H-1.4 Z" className="brg-jockey__tip" />
        <rect x="-8" y="-58" width="16" height="40" rx="5" className="brg-jockey__grip" />
        <path d="M-8 -48 H8 M-8 -42 H8 M-8 -36 H8" className="brg-jockey__ridge" />
        <circle cy="-61" r="5" className="brg-post" />
      </g>
    </svg>
  );
}

/** The resistance box in the left gap, its dial turned to R. */
function ResistanceBox({ known }: { known: number }) {
  return (
    <g>
      <path d="M208 164 V120 M282 164 V120" className="brg-lead" />
      <rect x="194" y="54" width="102" height="84" rx="7" className="brg-box" />
      <rect x="200" y="60" width="90" height="72" rx="4" className="brg-box__panel" />
      <g transform="translate(226 98)">
        {[1, 2, 3, 4, 5, 6].map((n) => {
          const a = ((n - 3.5) * 46 - 90) * (Math.PI / 180);
          return <circle key={n} cx={23 * Math.cos(a)} cy={23 * Math.sin(a)} r={n === known ? 2.8 : 1.6} className="brg-box__dot" data-on={n === known || undefined} />;
        })}
        <g className="brg-box__knob" style={{ transform: `rotate(${(known - 3.5) * 46}deg)` }}>
          <circle r="15" />
          <path d="M0 -13 V-3" />
        </g>
      </g>
      <text x="268" y="96" textAnchor="middle" className="brg-box__value">{known} Ω</text>
      <text x="268" y="114" textAnchor="middle" className="brg-box__name">R</text>
    </g>
  );
}

/** The unknown coil in the right gap: insulated wire wound on a wooden reel. */
function Coil() {
  return (
    <g>
      <path d="M478 164 V108 H490 M552 164 V108 H540" className="brg-lead" />
      <rect x="478" y="78" width="9" height="56" rx="3" className="brg-reel" />
      <rect x="543" y="78" width="9" height="56" rx="3" className="brg-reel" />
      <rect x="487" y="86" width="56" height="40" className="brg-coil" />
      {Array.from({ length: 11 }, (_, i) => (
        <path key={i} d={`M${489.5 + i * 5} 86 q3.4 20 0 40`} className="brg-coil__turn" />
      ))}
      <text x="515" y="68" textAnchor="middle" className="lab-label--strong brg-x">X</text>
    </g>
  );
}

/** The protective resistor in the galvanometer's lead. Closing the key over it puts a plain wire across it. */
function Protective({ isProtected }: { isProtected: boolean }) {
  return (
    <g>
      <path d="M455 44 H604 M676 44 H692" className="brg-lead" />
      <path d="M590 44 V20 H622 M660 20 H690 V44" className="brg-lead" />
      <path d="M622 20 L659 20" className="brg-key" style={{ transform: isProtected ? "rotate(-24deg)" : "none", transformOrigin: "622px 20px" }} />
      <circle cx="622" cy="20" r="3.4" className="brg-post" />
      <circle cx="660" cy="20" r="3.4" className="brg-post" />
      <rect x="604" y="34" width="72" height="20" rx="10" className="brg-protect" />
      <path d="M618 34 V54 M626 34 V54 M634 34 V54" className="brg-protect__band" />
      <text x="640" y="72" textAnchor="middle" className="brg-note">{PROTECTIVE_OHMS} Ω</text>
    </g>
  );
}
