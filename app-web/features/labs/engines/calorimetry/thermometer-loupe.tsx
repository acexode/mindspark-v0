/** Pixels for one degree in the loupe. */
const PX = 90;

/** The top of the thread against the scale, close up: each small line is 0.1 °C. */
export function ThermometerLoupe({ temperature }: { temperature: number }) {
  const y = (t: number) => 76 - (t - temperature) * PX;
  const first = Math.floor((temperature - 0.95) * 10);
  return (
    <svg viewBox="0 0 240 152" className="cal-loupe" aria-hidden="true">
      <defs>
        <clipPath id="cal-lens"><rect x="4" y="4" width="232" height="144" rx="18" /></clipPath>
      </defs>
      <g clipPath="url(#cal-lens)">
        <rect width="240" height="152" className="spr-loupe__back" />
        <rect x="52" width="136" height="152" className="cal-loupe__stem" />
        <rect x="76" width="16" height="152" className="cal-loupe__bore" />
        <path d="M76 152 V80 Q84 70 92 80 V152 Z" className="cal-bulb" />
        {Array.from({ length: 20 }, (_, i) => first + i).map((n) => {
          const half = n % 5 === 0;
          return (
            <g key={n}>
              <line x1="98" x2={n % 10 === 0 ? 134 : half ? 126 : 114} y1={y(n / 10)} y2={y(n / 10)} className="cal-loupe__tick" data-long={half || undefined} />
              {half && <text x="142" y={y(n / 10) + 6} className="cal-loupe__num">{(n / 10).toFixed(n % 10 === 0 ? 0 : 1)}</text>}
            </g>
          );
        })}
      </g>
      <rect x="4" y="4" width="232" height="144" rx="18" className="lab-loupe__rim" />
    </svg>
  );
}
