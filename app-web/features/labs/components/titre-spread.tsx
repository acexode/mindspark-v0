"use client";

import { CONCORDANT_SPREAD } from "@/lib/domain/simulations/titration/check";
import { concordantTitres } from "@/lib/domain/simulations/titration/model";
import { formatValue } from "../use-lab-motion";

interface Props {
  /** Accurate titres in run order, with their run labels; the rough run is left out. */
  runs: Array<{ label: string; titre: number }>;
  rough: number | null;
}

/** Where the titres fall on one scale, with the ones that agree within 0.20 cm³ picked out for averaging. */
export function TitreSpread({ runs, rough }: Props) {
  if (runs.length === 0) return null;
  const agreeing = new Set(concordantTitres(runs.map((r) => r.titre), CONCORDANT_SPREAD));
  const agreeingRuns = runs.filter((r) => agreeing.has(r.titre));
  // Runs with the same titre share one point; their labels are joined.
  const points = [...new Set(runs.map((r) => r.titre))]
    .sort((a, b) => a - b)
    .map((titre) => ({ titre, label: runs.filter((r) => r.titre === titre).map((r) => r.label).join(", "), row: 0 }));
  const all = [...runs.map((r) => r.titre), ...(rough === null ? [] : [rough])];
  const lo = Math.floor((Math.min(...all) - 0.2) * 10) / 10;
  const hi = Math.ceil((Math.max(...all) + 0.2) * 10) / 10;
  const x = (v: number) => 20 + ((v - lo) / Math.max(0.1, hi - lo)) * 380;
  // Labels of close points go on a second line so they never overlap.
  const rowEnds: number[] = [];
  for (const p of points) {
    const half = p.label.length * 3.6;
    const row = rowEnds.findIndex((end) => end < x(p.titre) - half);
    p.row = row === -1 ? rowEnds.length : row;
    rowEnds[p.row] = x(p.titre) + half + 4;
  }
  const tenths = Array.from({ length: Math.round((hi - lo) * 10) + 1 }, (_, i) => lo + i / 10);

  return (
    <figure className="lab-spread">
      <svg viewBox="0 0 420 92" role="img" aria-label={`Your titres on one scale. Agreeing: ${[...agreeing].map((t) => formatValue(t, 2)).join(", ")} cm³.`}>
        <line x1="20" y1="58" x2="400" y2="58" className="lab-spread__axis" />
        {tenths.map((t, i) => (
          <g key={i}>
            <line x1={x(t)} y1="54" x2={x(t)} y2="62" className="lab-spread__tick" />
            {i % 2 === 0 && (
              <text x={x(t)} y="80" textAnchor="middle" className="lab-spread__label">{formatValue(t, 1)}</text>
            )}
          </g>
        ))}
        {agreeingRuns.length >= 2 && (
          <rect x={x(Math.min(...agreeing)) - 8} y="20" width={x(Math.max(...agreeing)) - x(Math.min(...agreeing)) + 16} height="48" rx="10" className="lab-spread__band" />
        )}
        {rough !== null && (
          <g className="lab-spread__rough">
            <circle cx={x(rough)} cy="58" r="6" />
            <text x={x(rough)} y="12" textAnchor="middle">Rough</text>
          </g>
        )}
        {points.map((p) => (
          <g key={p.titre} className={agreeing.has(p.titre) ? "lab-spread__run is-agreeing" : "lab-spread__run"}>
            <circle cx={x(p.titre)} cy="58" r="6" />
            <text x={x(p.titre)} y={42 - p.row * 14} textAnchor="middle">{p.label}</text>
          </g>
        ))}
      </svg>
      <figcaption>
        Titres inside the band agree within {CONCORDANT_SPREAD.toFixed(2)} cm³: average those. The rough titre is left out.
      </figcaption>
    </figure>
  );
}
