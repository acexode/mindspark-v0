"use client";

import { floppiness } from "@/lib/domain/simulations/osmosis/model";
import { decimalsOf } from "@/lib/domain/simulations/random";
import { formatValue } from "../../use-lab-motion";
import { Strip } from "./strip";
import { RuleWithStrip } from "./strip-rule";

export interface TubeView {
  concentration: number;
  /** The strip is in this tube now. */
  inside: boolean;
  percent: number;
}

interface Props {
  tissue: "potato" | "yam";
  tubes: TubeView[];
  selected: number;
  minutes: number;
  /** The strip out on the bench, if one is. It has no mass while it is off the balance. */
  out: { percent: number; wet: boolean; mass: number | null } | null;
  /** The strip's length in mm while it lies on the rule. */
  rule: number | null;
}

const BENCH = 416;
const W = 58;
const H = 142;
const GAP = 88;

/** A row of labelled tubes with a strip in each, a clock, and the balance and forceps for the strip in hand. */
export function OsmosisApparatus({ tissue, tubes, selected, minutes, out, rule }: Props) {
  const left = (560 - (tubes.length * GAP - (GAP - W))) / 2;
  const angle = (minutes % 60) * 6;
  return (
    <svg viewBox="0 0 560 440" className="lab-svg osm-scene" aria-hidden="true">
      <defs>
        <linearGradient id="osm-round" x1="0" x2="1">
          <stop offset="0" stopColor="var(--chem-shade)" stopOpacity=".3" />
          <stop offset=".3" stopColor="var(--chem-shine)" stopOpacity=".28" />
          <stop offset=".6" stopColor="var(--chem-shade)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--chem-shade)" stopOpacity=".26" />
        </linearGradient>
      </defs>
      <rect x="0" y={BENCH} width="560" height="24" className="lab-bench-top" />
      <line x1="0" y1={BENCH} x2="560" y2={BENCH} className="lab-bench-edge" />

      {/* The rack of tubes, at the back */}
      <rect x={left + selected * GAP - 11} y="10" width={W + 22} height="224" rx="12" className="osm-chosen" />
      <rect x="14" y="186" width="532" height="13" rx="2" className="salt-wood" />
      {tubes.map((t, i) => (
        <g key={t.concentration} transform={`translate(${left + i * GAP} 26)`}>
          <path d={`M0 0 V${H - 14} Q0 ${H} 14 ${H} H${W - 14} Q${W} ${H} ${W} ${H - 14} V0 Z`} className="salt-tube__back" />
          <path d={`M3 26 V${H - 15} Q3 ${H - 3} 15 ${H - 3} H${W - 15} Q${W - 3} ${H - 3} ${W - 3} ${H - 15} V26 Z`} fill="var(--chem-clear)" opacity={0.42 + t.concentration * 0.16} />
          {t.inside && (
            <g transform={`translate(${W / 2} ${H - 9})`}>
              <Strip tissue={tissue} percent={t.percent} limp={floppiness(t.percent)} pose="tube" />
            </g>
          )}
          <path d={`M3 -1 V${H - 15} Q3 ${H - 3} 15 ${H - 3} H${W - 15} Q${W - 3} ${H - 3} ${W - 3} ${H - 15} V-1 Z`} fill="url(#osm-round)" />
          <path d={`M3 26 Q${W / 2} 32 ${W - 3} 26`} className="salt-tube__meniscus" />
          <path d={`M0 0 V${H - 14} Q0 ${H} 14 ${H} H${W - 14} Q${W} ${H} ${W} ${H - 14} V0`} className="salt-tube__glass" />
          <ellipse cx={W / 2} cy="0" rx={W / 2 + 2} ry="5" className="salt-tube__rim" />
        </g>
      ))}
      <path d="M14 122 H546 V138 H14 Z" className="salt-wood salt-wood--rail" />
      <rect x="18" y="138" width="9" height="50" className="salt-wood salt-wood--dark" />
      <rect x="533" y="138" width="9" height="50" className="salt-wood salt-wood--dark" />
      {tubes.map((t, i) => (
        <g key={t.concentration} transform={`translate(${left + i * GAP + W / 2} 206)`}>
          <rect x="-24" y="0" width="48" height="21" rx="4" className="salt-label" />
          <text x="0" y="15.5" textAnchor="middle" className="osm-label">{formatValue(t.concentration, Math.max(1, ...tubes.map((x) => decimalsOf(x.concentration))))}</text>
        </g>
      ))}

      {/* Clock */}
      <g transform="translate(494 322)">
        <circle r="44" className="osm-clock" />
        {Array.from({ length: 12 }, (_, i) => <line key={i} x1="0" y1="-38" x2="0" y2={i % 3 === 0 ? -30 : -34} transform={`rotate(${i * 30})`} className="osm-clock__tick" />)}
        {minutes > 0 && <path d={sector(29, Math.min(359.9, minutes * 6))} className="osm-clock__gone" />}
        <line x1="0" y1="5" x2="0" y2="-32" transform={`rotate(${angle})`} className="osm-clock__hand" />
        <circle r="3.4" className="lab-pivot" />
        <text x="0" y="66" textAnchor="middle" className="osm-label osm-label--quiet">{Math.round(minutes)} min</text>
      </g>

      {/* Balance */}
      <g transform="translate(28 300)">
        <path d="M22 28 H166 L158 38 H30 Z" className="salt-steel" />
        <rect x="84" y="38" width="20" height="16" className="salt-steel salt-steel--base" />
        <path d="M6 62 Q6 54 14 54 H174 Q182 54 182 62 L188 108 Q188 116 180 116 H8 Q0 116 0 108 Z" className="osm-balance" />
        <rect x="38" y="66" width="112" height="36" rx="5" className="osm-screen" />
        <text x="142" y="92" textAnchor="end" className="osm-screen__text">{formatValue(out?.mass ?? 0, 2)} g</text>
        {out && out.mass !== null && (
          <g transform="translate(46 18)">
            <Strip tissue={tissue} percent={out.percent} limp={floppiness(out.percent)} pose="flat" wet={out.wet} />
          </g>
        )}
      </g>

      {/* The same strip held at one end: firm or floppy */}
      {out && rule !== null && (
        <g transform="translate(236 362) scale(.56)">
          <RuleWithStrip tissue={tissue} percent={out.percent} mm={rule} />
        </g>
      )}
      <g transform="translate(288 318)">
        {out && rule === null && (
          <>
            <Strip tissue={tissue} percent={out.percent} limp={floppiness(out.percent)} pose="held" />
            <path d="M22 -8 Q-10 -12 -52 -34 M22 9 Q-14 4 -56 -28" className="osm-forceps" />
            <text x="30" y="88" textAnchor="middle" className="osm-label osm-label--quiet">held at one end</text>
          </>
        )}
      </g>
    </svg>
  );
}

function sector(r: number, deg: number): string {
  const rad = (deg * Math.PI) / 180;
  return `M0 0 V${-r} A${r} ${r} 0 ${deg > 180 ? 1 : 0} 1 ${r * Math.sin(rad)} ${-r * Math.cos(rad)} Z`;
}
