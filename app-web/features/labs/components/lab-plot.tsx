"use client";

import { MathText } from "@/components/ui/math-text";
import { leastSquares, niceTicks, type Point } from "@/lib/domain/labs/fit";

interface Props {
  title: string;
  xLabel: string;
  yLabel: string;
  points: Point[];
  /** The points the straight line belongs to: all of them, or only those on the straight part. */
  onLine: Point[];
  /** Draw the best-fit line through those points (once the gradient is settled). */
  showFit: boolean;
  /** The student's gradient, drawn through the mean of the same points for comparison. */
  studentGradient?: number | null;
  /** The points lie on a curve: join them smoothly instead of fitting a line. */
  curve?: boolean;
  /** The line begins at this x and is drawn back to the axis, dashed before it: a cooling line. */
  lineFrom?: number;
  /** The points leave the line after this x, so it is dashed beyond. */
  lineTo?: number;
  /** Start the y axis near the lowest reading instead of at zero. */
  freeY?: boolean;
}

const W = 560;
const H = 360;
const M = { left: 58, right: 22, top: 18, bottom: 40 };

/** The student's own readings plotted as crosses on graph paper, as they would draw them for WAEC. */
export function LabPlot({ title, xLabel, yLabel, points, onLine, showFit, studentGradient, curve, lineFrom, lineTo, freeY }: Props) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  // A free axis leaves a little room above the highest reading: a cooling line carried back passes above the peak.
  const xTicks = niceTicks(Math.min(0, ...xs), xs.length ? Math.max(1e-6, ...xs) : 1);
  const yTicks = freeY && ys.length ? niceTicks(Math.min(...ys), Math.max(...ys) + 0.08 * (Math.max(...ys) - Math.min(...ys)), 6, true) : niceTicks(Math.min(0, ...ys), ys.length ? Math.max(1e-6, ...ys) : 1);
  const x0 = xTicks[0];
  const x1 = xTicks.at(-1)!;
  const y0 = yTicks[0];
  const y1 = yTicks.at(-1)!;
  const sx = (x: number) => M.left + ((x - x0) / (x1 - x0)) * (W - M.left - M.right);
  const sy = (y: number) => H - M.bottom - ((y - y0) / (y1 - y0)) * (H - M.top - M.bottom);
  const fit = showFit && !curve ? leastSquares(onLine) : null;
  const mean = onLine.length ? { x: onLine.reduce((a, p) => a + p.x, 0) / onLine.length, y: onLine.reduce((a, p) => a + p.y, 0) / onLine.length } : null;
  const minor = (ticks: number[]) => ticks.slice(0, -1).flatMap((t, i) => [1, 2, 3, 4].map((k) => t + ((ticks[i + 1] - t) * k) / 5));

  const line = (gradient: number, intercept: number, from = x0, to = x1) => ({ x1: sx(from), y1: sy(gradient * from + intercept), x2: sx(to), y2: sy(gradient * to + intercept) });

  return (
    <figure className="lab-plot">
      <figcaption className="lab-plot__title">
        <MathText text={title} />
      </figcaption>
      <div className="lab-plot__frame">
        <span className="lab-plot__ylabel">
          <MathText text={yLabel} />
        </span>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Graph of your ${points.length} readings${fit ? ", with the line of best fit" : ""}`}>
          <defs>
            <clipPath id="plot-area">
              <rect x={M.left} y={M.top} width={W - M.left - M.right} height={H - M.top - M.bottom} />
            </clipPath>
          </defs>
          <g className="lab-plot__grid lab-plot__grid--minor">
            {minor(xTicks).map((t) => <line key={`x${t}`} x1={sx(t)} y1={M.top} x2={sx(t)} y2={H - M.bottom} />)}
            {minor(yTicks).map((t) => <line key={`y${t}`} x1={M.left} y1={sy(t)} x2={W - M.right} y2={sy(t)} />)}
          </g>
          <g className="lab-plot__grid">
            {xTicks.map((t) => <line key={`X${t}`} x1={sx(t)} y1={M.top} x2={sx(t)} y2={H - M.bottom} />)}
            {yTicks.map((t) => <line key={`Y${t}`} x1={M.left} y1={sy(t)} x2={W - M.right} y2={sy(t)} />)}
          </g>
          <g className="lab-plot__axis">
            <line x1={M.left} y1={sy(Math.max(y0, 0))} x2={W - M.right} y2={sy(Math.max(y0, 0))} />
            <line x1={M.left} y1={M.top} x2={M.left} y2={H - M.bottom} />
          </g>
          <g className="lab-plot__ticks">
            {xTicks.map((t) => (
              <text key={t} x={sx(t)} y={H - M.bottom + 18} textAnchor="middle">{trim(t)}</text>
            ))}
            {yTicks.map((t) => (
              <text key={t} x={M.left - 8} y={sy(t) + 4} textAnchor="end">{trim(t)}</text>
            ))}
          </g>
          <g clipPath="url(#plot-area)">
            {showFit && curve && <path d={smoothPath(points.map((p) => ({ x: sx(p.x), y: sy(p.y) })))} className="lab-plot__fit" fill="none" />}
            {fit && <line {...line(fit.gradient, fit.intercept, lineFrom ?? x0, lineTo ?? x1)} className="lab-plot__fit" />}
            {fit && lineTo !== undefined && <line {...line(fit.gradient, fit.intercept, lineTo, x1)} className="lab-plot__fit lab-plot__fit--back" />}
            {fit && lineFrom !== undefined && <line {...line(fit.gradient, fit.intercept, 0, lineFrom)} className="lab-plot__fit lab-plot__fit--back" />}
            {fit && lineFrom !== undefined && <circle cx={sx(0)} cy={sy(fit.intercept)} r="5" className="lab-plot__meets" />}
            {studentGradient && mean && <line {...line(studentGradient, mean.y - studentGradient * mean.x)} className="lab-plot__student" />}
          </g>
          <g className="lab-plot__points">
            {points.map((p, i) => (
              <path key={i} d={`M${sx(p.x) - 5} ${sy(p.y) - 5} l10 10 M${sx(p.x) + 5} ${sy(p.y) - 5} l-10 10`} />
            ))}
          </g>
        </svg>
        <span className="lab-plot__xlabel">
          <MathText text={xLabel} />
        </span>
      </div>
      {(fit || studentGradient || (showFit && curve)) && (
        <p className="lab-plot__legend">
          {showFit && curve && <span className="is-fit">Smooth curve through your points</span>}
          {fit && <span className="is-fit">{lineFrom !== undefined ? "Cooling line, carried back to 0" : onLine.length < points.length ? "Line of best fit through the straight part" : "Line of best fit through your points"}</span>}
          {studentGradient && <span className="is-student">Your gradient</span>}
        </p>
      )}
    </figure>
  );
}

/** A smooth curve through the points, left to right (Catmull-Rom as Béziers). */
function smoothPath(points: Point[]): string {
  const p = [...points].sort((a, b) => a.x - b.x);
  if (p.length < 2) return "";
  return p.slice(1).reduce((d, end, i) => {
    const start = p[i];
    const before = p[i - 1] ?? start;
    const after = p[i + 2] ?? end;
    return `${d} C${start.x + (end.x - before.x) / 6} ${start.y + (end.y - before.y) / 6} ${end.x - (after.x - start.x) / 6} ${end.y - (after.y - start.y) / 6} ${end.x} ${end.y}`;
  }, `M${p[0].x} ${p[0].y}`);
}

function trim(value: number): string {
  return String(Number(value.toFixed(4))).replace("-", "−");
}
