"use client";

import { MathText } from "@/components/ui/math-text";
import { leastSquares, niceTicks, type Point } from "@/lib/domain/labs/fit";

interface Props {
  title: string;
  xLabel: string;
  yLabel: string;
  points: Point[];
  /** Draw the best-fit line through the points (once the gradient is settled). */
  showFit: boolean;
  /** The student's gradient, drawn through the mean point for comparison. */
  studentGradient?: number | null;
}

const W = 560;
const H = 360;
const M = { left: 58, right: 22, top: 18, bottom: 40 };

/** The student's own readings plotted as crosses on graph paper, as they would draw them for WAEC. */
export function LabPlot({ title, xLabel, yLabel, points, showFit, studentGradient }: Props) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const xTicks = niceTicks(0, Math.max(0.1, ...xs));
  const yTicks = niceTicks(0, Math.max(0.1, ...ys));
  const x0 = xTicks[0];
  const x1 = xTicks.at(-1)!;
  const y0 = yTicks[0];
  const y1 = yTicks.at(-1)!;
  const sx = (x: number) => M.left + ((x - x0) / (x1 - x0)) * (W - M.left - M.right);
  const sy = (y: number) => H - M.bottom - ((y - y0) / (y1 - y0)) * (H - M.top - M.bottom);
  const fit = showFit ? leastSquares(points) : null;
  const mean = points.length ? { x: xs.reduce((a, b) => a + b, 0) / points.length, y: ys.reduce((a, b) => a + b, 0) / points.length } : null;
  const minor = (ticks: number[]) => ticks.slice(0, -1).flatMap((t, i) => [1, 2, 3, 4].map((k) => t + ((ticks[i + 1] - t) * k) / 5));

  const line = (gradient: number, intercept: number) => {
    const ya = gradient * x0 + intercept;
    const yb = gradient * x1 + intercept;
    return { x1: sx(x0), y1: sy(ya), x2: sx(x1), y2: sy(yb) };
  };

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
            <line x1={M.left} y1={H - M.bottom} x2={W - M.right} y2={H - M.bottom} />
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
            {fit && <line {...line(fit.gradient, fit.intercept)} className="lab-plot__fit" />}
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
      {(fit || studentGradient) && (
        <p className="lab-plot__legend">
          {fit && <span className="is-fit">Line of best fit through your points</span>}
          {studentGradient && <span className="is-student">Your gradient</span>}
        </p>
      )}
    </figure>
  );
}

function trim(value: number): string {
  return String(Number(value.toFixed(4)));
}
