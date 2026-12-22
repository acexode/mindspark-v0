"use client";

import { formatValue } from "../use-lab-motion";

const PX_PER_TENTH = 13;
const C = 70;

/**
 * A magnified look at the burette scale around the meniscus, the way a student crouches to read it at eye level:
 * every 0.1 cm³ division, read at the bottom of the curve to the nearest 0.05 cm³.
 */
export function BuretteLoupe({ reading }: { reading: number }) {
  const first = Math.floor((reading - 0.7) * 10);
  const last = Math.ceil((reading + 0.7) * 10);
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => first + i).filter((t) => t >= 0);
  const y = (tenths: number) => C + (tenths - reading * 10) * PX_PER_TENTH;
  return (
    <figure className="lab-loupe">
      <svg viewBox="0 0 140 140" aria-hidden="true">
        <defs>
          <clipPath id="loupe-clip">
            <circle cx="70" cy="70" r="66" />
          </clipPath>
        </defs>
        <g clipPath="url(#loupe-clip)">
          <rect width="140" height="140" className="lab-loupe__glass" />
          <rect x="28" y={C} width="84" height="80" className="lab-acid" />
          <path d={`M28 ${C - 5} Q70 ${C + 5} 112 ${C - 5} V${C} H28 Z`} className="lab-acid" />
          <path d={`M28 ${C - 5} Q70 ${C + 5} 112 ${C - 5}`} className="lab-loupe__meniscus" />
          {ticks.map((t) => {
            const whole = t % 10 === 0;
            const half = t % 5 === 0;
            return (
              <g key={t}>
                <line x1="28" y1={y(t)} x2={whole ? 76 : half ? 64 : 52} y2={y(t)} className="lab-loupe__tick" />
                {whole && (
                  <text x="82" y={y(t) + 4} className="lab-loupe__label">
                    {t / 10}
                  </text>
                )}
              </g>
            );
          })}
          <line x1="10" y1={C} x2="130" y2={C} className="lab-loupe__eye" />
        </g>
        <circle cx="70" cy="70" r="66" className="lab-loupe__rim" />
      </svg>
      <figcaption>
        Burette reads <strong className="num">{formatValue(reading, 2)} cm³</strong>
      </figcaption>
    </figure>
  );
}
