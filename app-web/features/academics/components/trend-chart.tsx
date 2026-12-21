import type { TermPoint } from "@/lib/domain/academic-planning/terms";

/**
 * Term averages as a line on the hero ink. The y-axis is zoomed to the scores (with room either side), because the
 * difference between 58% and 64% matters to a student and would vanish on a full 0–100 axis.
 */
export function TrendChart({ points }: { points: TermPoint[] }) {
  const shown = points.filter((p): p is TermPoint & { average: number } => p.average !== null);
  const W = 640;
  const H = 120;
  const PAD_X = 28;
  const PAD_Y = 22;
  const values = shown.map((p) => p.average);
  const lo = Math.max(0, Math.floor((Math.min(...values) - 8) / 5) * 5);
  const hi = Math.min(100, Math.ceil((Math.max(...values) + 8) / 5) * 5);
  const x = (i: number) => PAD_X + (shown.length === 1 ? 0 : (i / (shown.length - 1)) * (W - PAD_X * 2));
  const y = (v: number) => PAD_Y + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - PAD_Y * 2);
  const path = shown.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.average).toFixed(1)}`).join(" ");

  return (
    <figure className="acad-trend">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Term averages: ${shown.map((p) => `${p.label} ${p.average}%`).join(", ")}`}>
        <line x1={PAD_X} x2={W - PAD_X} y1={y(50)} y2={y(50)} className="acad-trend__ref" style={{ display: lo <= 50 && hi >= 50 ? undefined : "none" }} />
        <path d={path} className="acad-trend__line" vectorEffect="non-scaling-stroke" />
      </svg>
      <ol className="acad-trend__points" aria-hidden="true">
        {shown.map((p, i) => (
          <li key={p.termId} style={{ left: `${(x(i) / W) * 100}%`, top: `${(y(p.average) / H) * 100}%` }}>
            <span className="acad-trend__dot" />
            <span className="acad-trend__value num">{p.average}</span>
          </li>
        ))}
      </ol>
      <ol className="acad-trend__labels" aria-hidden="true">
        {shown.map((p, i) => (
          <li key={p.termId} style={{ left: `${(x(i) / W) * 100}%` }}>{p.short}</li>
        ))}
      </ol>
    </figure>
  );
}
