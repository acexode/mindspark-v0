import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "@phosphor-icons/react/dist/ssr";
import { metricVerdict, type TrendMetric, type TrendPoint, type TrendReading } from "@/lib/domain/exam-analytics/trend";

interface Props {
  points: TrendPoint[];
  reading: TrendReading;
  /** The latest paper's Coach tab. */
  href: string;
  /** "UTME full mock", "Physics". */
  kicker: string;
  accent?: string;
}

const STATS: Array<{ metric: TrendMetric; label: string; unit: (n: number) => string }> = [
  { metric: "scorePercent", label: "Score", unit: (n) => `${n}%` },
  { metric: "secondsPerQuestion", label: "A question", unit: (n) => `${n}s` },
  { metric: "slips", label: "Rushed slips", unit: String },
  { metric: "blanks", label: "Blanks", unit: String },
];

const day = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(iso));

/**
 * The coach's trend in small, for the UTME and WAEC/NECO hubs (plan 3.5): the score on each of the last few timed
 * papers, what changed in a sentence, and the latest numbers with which way they moved. The Coach tab has the rest.
 */
export function HubTrend({ points, reading, href, kicker, accent }: Props) {
  const latest = points[points.length - 1]!;
  return (
    <article className="card hub-trend subject" style={accent ? ({ "--s": accent } as CSSProperties) : undefined}>
      <div className="hub-trend__top">
        <span className="hub-trend__kicker">{kicker}</span>
        <Link className="hub-trend__link" href={href}>
          Open the coach <ArrowRight size={14} weight="bold" aria-hidden="true" />
        </Link>
      </div>
      <div className="hub-trend__body">
        <ol className="hub-trend__bars" aria-label={`Score on your last ${points.length} timed papers, oldest first`}>
          {points.map((p, i) => (
            <li key={p.sessionId} data-latest={i === points.length - 1 || undefined}>
              <span className="hub-trend__pct num">{p.scorePercent}%</span>
              <span className="hub-trend__bar" style={{ "--h": Math.max(6, p.scorePercent) } as CSSProperties} aria-hidden="true" />
              <span className="hub-trend__day">{day(p.at)}</span>
            </li>
          ))}
        </ol>
        <div className="hub-trend__reading">
          {reading.lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </div>
      <dl className="hub-trend__stats">
        {STATS.map((s) => {
          const verdict = metricVerdict(points, s.metric);
          const up = latest[s.metric] > points[0]![s.metric];
          const Arrow = up ? ArrowUpRight : ArrowDownRight;
          return (
            <div key={s.metric}>
              <dt>{s.label}</dt>
              <dd>
                <b className="num">{s.unit(latest[s.metric])}</b>
                {verdict && (
                  <small data-good={verdict === "better" || undefined}>
                    <Arrow size={12} weight="bold" aria-hidden="true" />
                    {verdict}
                  </small>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </article>
  );
}
