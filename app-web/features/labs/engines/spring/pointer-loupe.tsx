"use client";

import { PARALLAX } from "@/lib/domain/simulations/spring/model";

/** Pixels per centimetre in the loupe, and how much of the rule it shows either side. */
const PX = 38;

/**
 * The pointer against the rule as the eye sees it. The strip of mirror shows the pointer's image: the two line up
 * only when the eye is level, which is how a careful student avoids parallax.
 */
export function PointerLoupe({ pointer, eye }: { pointer: number; eye: number }) {
  const slant = (pointer - eye) * PARALLAX;
  const seen = pointer + slant;
  const first = Math.floor((seen - 2) * 10);
  const y = (cm: number) => 72 + (cm - seen) * PX;
  // The image is as far behind the mirror as the pointer is in front, so it slips the other way by the same amount.
  const image = Math.max(-64, Math.min(64, -2 * slant * PX));
  return (
    <svg viewBox="0 0 200 144" className="spr-loupe" aria-hidden="true">
      <defs>
        <clipPath id="spr-lens">
          <rect x="4" y="4" width="192" height="136" rx="18" />
        </clipPath>
      </defs>
      <g clipPath="url(#spr-lens)">
        <rect x="0" y="0" width="200" height="144" className="spr-loupe__back" />
        <rect x="76" y="0" width="124" height="144" className="lab-rule" />
        <rect x="78" y="0" width="26" height="144" className="spr-mirror" />
        {Array.from({ length: 42 }, (_, i) => first + i)
          .filter((mm) => mm >= 0)
          .map((mm) => (
            <g key={mm} className="lab-rule-ticks">
              <line x1="104" x2={104 + (mm % 10 === 0 ? 38 : mm % 5 === 0 ? 27 : 17)} y1={y(mm / 10)} y2={y(mm / 10)} />
              {mm % 10 === 0 && <text x="188" y={y(mm / 10) + 6} textAnchor="end" className="spr-loupe__num">{mm / 10}</text>}
            </g>
          ))}
        <path d={`M78 ${72 + image} H104`} className="spr-loupe__image" />
        <path d="M0 65 H74 L104 72 L74 79 H0 Z" className="spr-pointer" />
      </g>
      <rect x="4" y="4" width="192" height="136" rx="18" className="lab-loupe__rim" />
    </svg>
  );
}
