const BENCH = 296;

interface Props {
  /** Volumes measured out, cm³; `z` when the flask holds the unlabelled solution. */
  thiosulphate: number;
  water: number;
  total: number;
  acid: number;
  z: boolean;
  /** The acid is in the flask. */
  mixed: boolean;
  /** 1 clear, 0 fully cloudy. */
  shows: number;
}

/** The bench from the side: three cylinders measured out, and the flask standing on its paper. */
export function FlaskApparatus({ thiosulphate, water, total, acid, z, mixed, shows }: Props) {
  const depth = mixed ? 62 : 53;
  const top = 270 - depth;
  // The flask's walls slope in: half the width at a height above its base.
  const half = (h: number) => 66 - (h * 50) / 130;
  const liquid = `M-${half(depth)} ${top} H${half(depth)} L64 265 Q66 275 56 275 H-56 Q-66 275 -64 265 Z`;
  return (
    <svg viewBox="0 42 440 278" className="lab-svg rate-scene" aria-hidden="true">
      <rect x="0" y={BENCH} width="440" height="24" className="lab-bench-top" />
      <line x1="0" y1={BENCH} x2="440" y2={BENCH} className="lab-bench-edge" />

      <Cylinder x={46} volume={mixed ? 0 : thiosulphate} scale={total} label={z ? "Z" : "Na₂S₂O₃"} note={mixed ? "" : `${thiosulphate} cm³`} />
      {!z && <Cylinder x={120} volume={mixed ? 0 : water} scale={total} label="Water" note={mixed ? "" : `${water} cm³`} />}
      <Cylinder x={190} volume={mixed ? 0 : acid} scale={20} small label="HCl" note={mixed ? "" : `${acid} cm³`} tint />

      {/* The paper with its cross, seen edge-on in perspective, and the flask on it */}
      <g transform="translate(332 0)">
        <path d="M-86 294 L-62 276 H62 L86 294 Z" className="cross-paper" />
        <path d="M-22 281 L26 290 M22 281 L-26 290" className="rate-cross" />
        {mixed && (
          <>
            <path d={liquid} className="cross-liquid" />
            <path d={liquid} className="cross-sulphur" opacity={1 - shows} />
          </>
        )}
        <path d="M-17 96 Q-22 92 -20 90 M17 96 Q22 92 20 90 M-17 92 V140 L-65 264 Q-68 276 -56 276 H56 Q68 276 65 264 L17 140 V92" className="cal-glass" />
        <path d="M-12 150 L-48 246" className="rate-shine" />
        {mixed && <path d={`M-${half(depth)} ${top} Q0 ${top + 5} ${half(depth)} ${top}`} className="lab-meniscus" />}
      </g>
    </svg>
  );
}

function Cylinder({ x, volume, scale, label, note, small, tint }: { x: number; volume: number; scale: number; label: string; note: string; small?: boolean; tint?: boolean }) {
  const w = small ? 11 : 16;
  const height = small ? 96 : 140;
  const base = BENCH - 8;
  const level = base - (volume / scale) * (height - 16);
  return (
    <g transform={`translate(${x} 0)`}>
      {volume > 0 && <rect x={-w + 2} y={level} width={2 * w - 4} height={base - level} className={tint ? "rate-acid" : "cal-water"} />}
      {volume > 0 && <path d={`M${-w + 2} ${level} Q0 ${level + 4} ${w - 2} ${level}`} className="lab-meniscus" />}
      <path d={`M${-w - 3} ${base - height} L${-w} ${base - height + 4} V${base} H${w} V${base - height + 2}`} className="cal-glass" />
      {Array.from({ length: 10 }, (_, i) => (
        <line key={i} x1={w - (i % 5 === 4 ? 11 : 7)} x2={w - 1} y1={base - ((i + 1) / 10) * (height - 16)} y2={base - ((i + 1) / 10) * (height - 16)} className="lab-grad" />
      ))}
      <rect x={-w - 8} y={base} width={2 * w + 16} height="8" rx="2.5" className="lab-glass" />
      <text x="0" y={base - height - 24} textAnchor="middle" className="lab-label--strong rate-name">{label}</text>
      <text x="0" y={base - height - 8} textAnchor="middle" className="lab-label rate-note">{note}</text>
    </g>
  );
}
