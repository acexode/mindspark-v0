"use client";

/**
 * A strip of potato or yam, drawn as a thick stroke so it can swell, shrink and bend. Lengths are for a strip that
 * has not changed; `percent` is its change in mass.
 */
interface Props {
  tissue: "potato" | "yam";
  percent: number;
  /** 0 firm to 1 floppy. */
  limp: number;
  length?: number;
  /** Lying in a tube (upright), held at one end by forceps, or flat on the balance. */
  pose: "tube" | "held" | "flat";
  wet?: boolean;
}

export function Strip({ tissue, percent, limp, length = 92, pose, wet }: Props) {
  // Mass goes with volume, so each side changes by about a third of the percentage; drawn a little stronger to be seen.
  const side = 1 + percent / 130;
  const L = length * (1 + percent / 260);
  const thick = 17 * side;
  const d = path(pose, L, limp);
  return (
    <g>
      <path d={d} fill="none" stroke={`var(--tissue-${tissue}-edge)`} strokeWidth={thick + 2.4} strokeLinejoin="round" />
      <path d={d} fill="none" stroke={`var(--tissue-${tissue})`} strokeWidth={thick} strokeLinejoin="round" />
      <path d={d} fill="none" stroke="var(--chem-shine)" strokeWidth={thick * 0.26} opacity={wet ? 0.75 : 0.42} transform={pose === "tube" ? `translate(${-thick * 0.22} 0)` : `translate(0 ${-thick * 0.22})`} />
      <path d={d} fill="none" stroke={`var(--tissue-${tissue}-edge)`} strokeWidth={thick * 0.5} strokeDasharray="1.2 9.4" opacity=".4" />
      {limp > 0.45 && <path d={d} fill="none" stroke={`var(--tissue-${tissue}-edge)`} strokeWidth="1.2" strokeDasharray="7 5" opacity={(limp - 0.3) * 0.9} />}
      {wet && [0.18, 0.5, 0.82].map((t) => <ellipse key={t} cx={pose === "tube" ? 0 : L * t} cy={pose === "tube" ? -L * t : thick * 0.62} rx="2.6" ry="3.6" className="salt-dew" />)}
    </g>
  );
}

function path(pose: Props["pose"], L: number, limp: number): string {
  if (pose === "tube") {
    const lean = limp * 13;
    return `M0 0 C${lean} ${-L * 0.3} ${-lean} ${-L * 0.65} ${lean * 0.9} ${-L * (1 - limp * 0.12)}`;
  }
  if (pose === "held") {
    // A cantilever: stiff tissue stays level, soft tissue hangs down.
    const drop = limp * L * 0.82;
    const reach = L * (1 - limp * 0.42);
    return `M0 0 C${reach * 0.42} 0 ${reach * (0.92 - limp * 0.1)} ${drop * 0.22} ${reach} ${drop + 1}`;
  }
  return `M0 0 Q${L / 2} ${-limp * 3} ${L} ${limp * 2}`;
}
