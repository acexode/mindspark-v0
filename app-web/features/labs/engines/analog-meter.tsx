"use client";

import { roundTo } from "@/lib/domain/simulations/random";
import { formatValue } from "../use-lab-motion";

interface Props {
  symbol: "A" | "V";
  name: string;
  value: number;
  max: number;
  /** Smallest division. */
  step: number;
  unit: string;
}

const SWEEP = 50; // degrees either side of upright

/** A moving-coil meter face: a scale, a needle that settles on the reading, and the reading in words below. */
export function AnalogMeter({ symbol, name, value, max, step, unit }: Props) {
  const major = max <= 1 ? 0.1 : max <= 3 ? 0.5 : 1;
  const minor = major / 5;
  const ticks = Math.round(max / minor);
  const labelEvery = max <= 1 ? 2 : 1;
  const decimals = (String(step).split(".")[1] ?? "").length;
  const angle = -SWEEP + (2 * SWEEP * Math.min(value, max)) / max;

  return (
    <figure className="lab-meter">
      <svg viewBox="0 0 200 118" className="lab-meter__face" aria-hidden="true">
        <rect x="2" y="2" width="196" height="114" rx="14" className="lab-meter__case" />
        <rect x="12" y="10" width="176" height="96" rx="8" className="lab-meter__dial" />
        <path d={arcPath(100, 104, 74)} className="lab-meter__arc" />
        {Array.from({ length: ticks + 1 }, (_, i) => {
          const isMajor = i % 5 === 0;
          const a = -SWEEP + (2 * SWEEP * i) / ticks;
          const [x1, y1] = polar(100, 104, 74, a);
          const [x2, y2] = polar(100, 104, isMajor ? 64 : 69, a);
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={isMajor ? "lab-meter__major" : "lab-meter__minor"} />;
        })}
        {Array.from({ length: Math.round(max / major) + 1 }, (_, i) => i)
          .filter((i) => i % labelEvery === 0)
          .map((i) => {
            const a = -SWEEP + (2 * SWEEP * i * major) / max;
            const [x, y] = polar(100, 104, 54, a);
            return (
              <text key={i} x={x} y={y + 3} textAnchor="middle" className="lab-meter__label">
                {Number((i * major).toFixed(1))}
              </text>
            );
          })}
        <text x="100" y="76" textAnchor="middle" className="lab-meter__symbol">
          {symbol}
        </text>
        <g className="lab-meter__needle" style={{ transform: `rotate(${angle}deg)`, transformOrigin: "100px 104px" }}>
          <line x1="100" y1="104" x2="100" y2="34" />
        </g>
        <circle cx="100" cy="104" r="6" className="lab-meter__hub" />
      </svg>
      <figcaption className="lab-meter__reading">
        <span>{name}</span>
        <strong className="num">
          {formatValue(value, decimals)} {unit}
        </strong>
      </figcaption>
    </figure>
  );
}

function polar(cx: number, cy: number, r: number, deg: number): [number, number] {
  const rad = (deg * Math.PI) / 180;
  // Two decimals: sines can differ in the last digit between the server and the browser.
  return [roundTo(cx + r * Math.sin(rad), 2), roundTo(cy - r * Math.cos(rad), 2)];
}

function arcPath(cx: number, cy: number, r: number): string {
  const [x1, y1] = polar(cx, cy, r, -SWEEP);
  const [x2, y2] = polar(cx, cy, r, SWEEP);
  return `M${x1} ${y1} A${r} ${r} 0 0 1 ${x2} ${y2}`;
}
