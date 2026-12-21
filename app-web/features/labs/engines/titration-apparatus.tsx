"use client";

import type { FlaskPhase } from "@/lib/domain/simulations/titration/model";

/** Burette scale on the drawing: 0.00 cm³ at the top line, 6 px per cm³. */
export const SCALE = { top: 40, perCm3: 6 } as const;
const X = 168;
const W = 16;

interface Props {
  capacity: number;
  /** Burette reading at the meniscus, cm³. */
  level: number;
  phase: FlaskPhase;
  /** Colour name for the flask, from the indicator. */
  colour: string;
  tapOpen: boolean;
  /** Changes each time a drop falls, to replay the drop and the splash. */
  dropKey: number;
  flash: boolean;
  onTap: () => void;
}

/** Retort stand, burette with its tap, and the conical flask on a white tile. */
export function TitrationApparatus({ capacity, level, phase, colour, tapOpen, dropKey, flash, onTap }: Props) {
  const bottom = SCALE.top + capacity * SCALE.perCm3;
  const surface = SCALE.top + Math.min(capacity, level) * SCALE.perCm3;
  return (
    <svg viewBox="0 0 360 500" className="lab-svg" aria-hidden="true">
      <rect x="0" y="482" width="360" height="18" className="lab-bench-top" />
      <line x1="0" y1="482" x2="360" y2="482" className="lab-bench-edge" />

      {/* Stand and burette clamp */}
      <rect x="20" y="468" width="120" height="14" rx="4" className="lab-metal-dark" />
      <rect x="40" y="16" width="9" height="456" rx="2" className="lab-metal" />
      <rect x="34" y="139" width="21" height="18" rx="4" className="lab-metal-dark" />
      <rect x="54" y="144" width="106" height="8" rx="4" className="lab-metal" />
      <path d={`M156 140 h8 v16 h-8 z M188 140 h8 v16 h-8 z`} className="lab-metal-dark" />

      {/* Burette: glass, acid below the meniscus, graduations */}
      <rect x={X} y={SCALE.top - 18} width={W} height={bottom - SCALE.top + 22} rx="3" className="lab-glass" />
      <rect x={X + 2} y={surface} width={W - 4} height={Math.max(0, bottom - surface + 2)} className="lab-acid" />
      <path d={`M${X + 2} ${surface} q${(W - 4) / 2} 4 ${W - 4} 0`} className="lab-meniscus" />
      <path d={`M${X + 2} ${bottom + 2} L${X + 6} ${bottom + 20} h4 L${X + W - 2} ${bottom + 2} z`} className="lab-acid" />
      <path d={`M${X} ${bottom + 2} L${X + 5} ${bottom + 22} h6 L${X + W} ${bottom + 2}`} className="lab-glass-line" />
      {Array.from({ length: capacity + 1 }, (_, cm) => (
        <line key={cm} x1={X} y1={SCALE.top + cm * SCALE.perCm3} x2={X + (cm % 5 === 0 ? 9 : 5)} y2={SCALE.top + cm * SCALE.perCm3} className="lab-grad" />
      ))}
      {Array.from({ length: capacity / 5 + 1 }, (_, i) => (
        <text key={i} x={X - 5} y={SCALE.top + i * 5 * SCALE.perCm3 + 3} textAnchor="end" className="lab-scale-label">
          {i * 5}
        </text>
      ))}

      {/* Tap: press it to open or close */}
      <g className="lab-tap" onClick={onTap}>
        <rect x={X - 2} y={bottom + 22} width={W + 4} height="14" rx="3" className="lab-glass" />
        <g style={{ transform: `rotate(${tapOpen ? 90 : 0}deg)`, transformOrigin: `${X + W / 2}px ${bottom + 29}px` }} className="lab-tap__handle">
          <rect x={X - 16} y={bottom + 26} width={W + 32} height="6" rx="3" />
        </g>
        <rect x={X - 24} y={bottom + 12} width={W + 48} height="34" fill="transparent" />
      </g>
      <path d={`M${X + 6} ${bottom + 36} h4 l-1 18 h-2 z`} className="lab-glass" />

      {/* Falling acid */}
      {tapOpen && <line x1={X + 8} y1={bottom + 54} x2={X + 8} y2="438" className="lab-stream" />}
      {!tapOpen && dropKey > 0 && <circle key={dropKey} cx={X + 8} cy={bottom + 58} r="2.6" className="lab-drop lab-acid" />}

      {/* Conical flask on a white tile */}
      <rect x="96" y="474" width="160" height="8" rx="1.5" className="lab-tile" />
      <path d="M166 398 h20 v26 l48 46 q4 4 -2 4 h-112 q-6 0 -2 -4 l48 -46 z" className="lab-glass" />
      <path d="M144 444 h64 l26 26 q4 4 -2 4 h-112 q-6 0 -2 -4 z" className="lab-flask" data-colour={colour} data-phase={phase} />
      {flash && <ellipse key={`f${dropKey}`} cx="176" cy="452" rx="14" ry="4" className="lab-splash" data-colour={colour} />}
      <path d="M166 398 h20 v26 l48 46 q4 4 -2 4 h-112 q-6 0 -2 -4 l48 -46 z" className="lab-glass-line" fill="none" />
    </svg>
  );
}
