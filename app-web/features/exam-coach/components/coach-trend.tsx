import type { CSSProperties } from "react";
import { ArrowDownRight, ArrowUpRight, ChartLineUp } from "@phosphor-icons/react/dist/ssr";
import { metricVerdict, type TrendMetric, type TrendPoint, type TrendReading } from "@/lib/domain/exam-analytics/trend";

interface Props {
  points: TrendPoint[];
  reading: TrendReading;
  noun: { one: string; many: string };
}

const ROWS: Array<{ metric: TrendMetric; label: string; short: string; unit: (n: number) => string }> = [
  { metric: "scorePercent", label: "Score", short: "Score", unit: (n) => `${n}%` },
  { metric: "secondsPerQuestion", label: "Time per question", short: "Time a question", unit: (n) => `${n}s` },
  { metric: "slips", label: "Rushed slips", short: "Slips", unit: String },
  { metric: "blanks", label: "Blanks", short: "Blanks", unit: String },
  { metric: "rightToWrong", label: "Changed right to wrong", short: "Right to wrong", unit: String },
];

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" }).format(new Date(iso));

/**
 * "Since your last mocks": the same five numbers for each of the last few timed papers, as small bar rows (one per
 * measure, so each keeps its own scale), with the sentences that say what changed and a table of the numbers.
 */
export function CoachTrend({ points, reading, noun }: Props) {
  if (points.length === 0) return null;
  const latest = points[points.length - 1];
  return (
    <section className="utme-section" aria-labelledby="trend-title">
      <div className="utme-section__head">
        <h2 id="trend-title">Since your last {noun.many}</h2>
        <p>
          <ChartLineUp size={14} weight="bold" aria-hidden="true" /> {points.length === 1 ? `Your first timed ${noun.one}` : `Your last ${points.length} timed ${noun.many}`}
        </p>
      </div>
      <div className="card coach-trend" data-single={points.length === 1 || undefined}>
        <div className="coach-trend__reading">
          {reading.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>

        {points.length === 1 ? (
          <dl className="coach-trend__single">
            {ROWS.map((r) => (
              <div key={r.metric}>
                <dt>{r.label}</dt>
                <dd className="num">{r.unit(latest[r.metric])}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="coach-trend__rows" aria-hidden="true">
            {ROWS.map((r) => (
              <TrendRow key={r.metric} points={points} metric={r.metric} label={r.label} unit={r.unit} />
            ))}
            <div className="coach-trend__row coach-trend__row--dates">
              <span />
              <div className="coach-trend__bars">
                {points.map((p, i) => (
                  <span key={p.sessionId} data-latest={i === points.length - 1 || undefined}>
                    {day(p.at)}
                  </span>
                ))}
              </div>
              <span />
            </div>
          </div>
        )}

        {points.length > 1 && (
          <details className="coach-trend__table">
            <summary>See the numbers</summary>
            <div className="coach-trend__scroll">
              <table>
                <caption className="sr-only">Your last {points.length} timed {noun.many}, oldest first</caption>
                <thead>
                  <tr>
                    <th scope="col">{noun.one[0].toUpperCase() + noun.one.slice(1)}</th>
                    {ROWS.map((r) => (
                      <th key={r.metric} scope="col">
                        {r.short}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {points.map((p) => (
                    <tr key={p.sessionId}>
                      <th scope="row">{day(p.at)}</th>
                      {ROWS.map((r) => (
                        <td key={r.metric} className="num">
                          {r.unit(p[r.metric])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

function TrendRow({ points, metric, label, unit }: { points: TrendPoint[]; metric: TrendMetric; label: string; unit: (n: number) => string }) {
  const values = points.map((p) => p[metric]);
  const max = metric === "scorePercent" ? 100 : Math.max(1, ...values);
  const from = values[0];
  const to = values[values.length - 1];
  const verdict = metricVerdict(points, metric);
  const Arrow = to > from ? ArrowUpRight : ArrowDownRight;
  return (
    <div className="coach-trend__row">
      <span className="coach-trend__label">{label}</span>
      <div className="coach-trend__bars">
        {points.map((p, i) => (
          <span
            key={p.sessionId}
            className="coach-trend__bar"
            data-latest={i === points.length - 1 || undefined}
            style={{ "--h": Math.max(4, (p[metric] / max) * 100) } as CSSProperties}
            title={`${day(p.at)}: ${unit(p[metric])}`}
          />
        ))}
      </div>
      <span className="coach-trend__value">
        <b className="num">{unit(to)}</b>
        {verdict && (
          <small data-good={verdict === "better" || undefined}>
            <Arrow size={12} weight="bold" aria-hidden="true" />
            {verdict}
          </small>
        )}
      </span>
    </div>
  );
}
