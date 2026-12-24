/** Looking straight down through the liquid at the cross: what the student watches while the clock runs. */
export function CrossView({ shows, filled }: { /** 1 sharp, 0 hidden. */ shows: number; filled: boolean }) {
  return (
    <svg viewBox="-130 -130 260 260" className="cross-view" aria-hidden="true">
      <defs>
        <radialGradient id="cross-depth" r=".5">
          <stop offset=".62" stopColor="var(--chem-shade)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--chem-shade)" stopOpacity=".26" />
        </radialGradient>
        <clipPath id="cross-flask"><circle r="104" /></clipPath>
      </defs>
      <rect x="-130" y="-130" width="260" height="260" rx="14" className="cross-paper" />
      {/* The cross runs a little past the flask, so what is hidden and what is not can be compared. */}
      <g className="cross-ink"><path d="M-52 -52 L52 52 M52 -52 L-52 52" /></g>
      <g clipPath="url(#cross-flask)">
        {filled && <circle r="104" className="cross-liquid" />}
        <circle r="104" className="cross-sulphur" opacity={1 - shows} />
      </g>
      <circle r="104" fill="url(#cross-depth)" />
      <circle r="104" className="cross-glass" />
      <circle r="38" className="cross-neck" />
      <path d="M-84 -48 A97 97 0 0 1 -38 -89" className="cross-shine" />
    </svg>
  );
}
