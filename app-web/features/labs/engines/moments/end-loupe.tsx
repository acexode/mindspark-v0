/** Pixels for one centimetre at the end of the rule. */
const PX = 62;
const HALF_RULE_CM = 50;

/** The right-hand end of the rule beside its level mark, close up: the last tenth of a degree shows here. */
export function EndLoupe({ tilt }: { tilt: number }) {
  // True to scale near level; far from it the rule is held at the edge of the glass, so it never leaves the picture.
  const drop = 96 * Math.tanh((HALF_RULE_CM * Math.sin((tilt * Math.PI) / 180) * PX) / 96);
  return (
    <svg viewBox="0 0 240 150" className="mom-loupe" aria-hidden="true">
      <defs>
        <clipPath id="mom-lens"><rect x="4" y="4" width="232" height="142" rx="18" /></clipPath>
      </defs>
      <g clipPath="url(#mom-lens)">
        <rect width="240" height="150" className="spr-loupe__back" />
        <rect x="150" width="90" height="150" className="mom-card" />
        {Array.from({ length: 13 }, (_, i) => i - 6).map((i) => (
          <line key={i} x1="150" x2={i === 0 ? 240 : 162} y1={75 + i * 12} y2={75 + i * 12} className={i === 0 ? "mom-level" : "mom-card__tick"} />
        ))}
        <g transform={`translate(0 ${drop}) rotate(${tilt} 142 75)`}>
          <rect x="-20" y="29" width="162" height="92" className="lab-rule" />
          {Array.from({ length: 6 }, (_, i) => (
            <line key={i} x1={142 - i * 32} x2={142 - i * 32} y1="121" y2={i === 0 ? 86 : 98} className="mom-loupe__tick" />
          ))}
          <line x1="96" x2="142" y1="75" y2="75" className="mom-line" />
          <path d="M142 75 l-10 -6 v12 z" className="mom-tip" />
        </g>
      </g>
      <rect x="4" y="4" width="232" height="142" rx="18" className="lab-loupe__rim" />
    </svg>
  );
}
