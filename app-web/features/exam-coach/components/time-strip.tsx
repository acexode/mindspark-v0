import type { CSSProperties } from "react";
import { planBlocks, sinkMarks, ticks, timelineBlocks } from "@/lib/domain/exam-analytics/timeline";
import type { CoachAnalysis } from "@/lib/domain/exam-analytics/types";
import type { CoachSubject } from "@/lib/server/exams/coach";

interface Props {
  analysis: CoachAnalysis;
  subjects: CoachSubject[];
}

const pct = (seconds: number, total: number) => `${Math.max(0, Math.min(100, (seconds / total) * 100)).toFixed(3)}%`;
const minutes = (seconds: number) => Math.round(seconds / 60);

/**
 * Where the time went, drawn to the scale of the whole paper: last time's blocks by subject with time sinks
 * marked, the unused time at the end, and next time's plan on the same scale underneath.
 */
export function TimeStrip({ analysis, subjects }: Props) {
  const total = analysis.secondsAllowed;
  const blocks = timelineBlocks(analysis.spans);
  const sinks = sinkMarks(analysis.spans, analysis.sinkIds);
  const plan = analysis.plan ? planBlocks(analysis.plan) : [];
  const accent = (section: number) => ({ "--s": subjects.find((s) => s.subjectId === analysis.sections[section]?.subjectId)?.accent }) as CSSProperties;
  const unused = total - analysis.secondsUsed;
  const label = `Time used: ${analysis.sections.map((s) => `${s.name} ${minutes(s.seconds)} minutes`).join(", ")}${unused >= 60 ? `, ${minutes(unused)} minutes not used` : ""}. ${sinks.length} time sink${sinks.length === 1 ? "" : "s"}.`;

  return (
    <div className="coach-strip">
      <div className="coach-strip__row">
        <span className="coach-strip__label">This paper</span>
        <div className="coach-strip__track" role="img" aria-label={label}>
          {blocks.map((b, i) => (
            <span key={i} className="coach-strip__block" style={{ ...accent(b.section), left: pct(b.from, total), width: pct(b.to - b.from, total) }} />
          ))}
          {unused >= 60 && <span className="coach-strip__unused" style={{ left: pct(analysis.secondsUsed, total), width: pct(unused, total) }} />}
          {sinks.map((s) => (
            <span key={s.q} className="coach-strip__sink" style={{ left: pct(s.at, total) }} title={`${minutes(s.seconds) || 1} min on one question`} />
          ))}
        </div>
      </div>
      {plan.length > 0 && (
        <div className="coach-strip__row">
          <span className="coach-strip__label">Next time</span>
          <div className="coach-strip__track coach-strip__track--plan" role="img" aria-label={`Plan: ${analysis.plan!.rows.map((r) => `${r.name} ${r.minutes} minutes`).join(", ")}, then ${analysis.plan!.reviewMinutes} minutes to review.`}>
            {plan.map((b, i) =>
              b.section === "review" ? (
                <span key={i} className="coach-strip__review" style={{ left: pct(b.from, total), width: pct(b.to - b.from, total) }} />
              ) : (
                <span key={i} className="coach-strip__block" style={{ ...accent(b.section), left: pct(b.from, total), width: pct(b.to - b.from, total) }} />
              ),
            )}
          </div>
        </div>
      )}
      <div className="coach-strip__row" aria-hidden="true">
        <span />
        <div className="coach-strip__ticks">
          {ticks(total).map((t) => (
            <span key={t} style={{ left: pct(t, total) }}>
              {minutes(t)}
              {t === 0 ? " min" : ""}
            </span>
          ))}
        </div>
      </div>
      <ul className="coach-strip__legend">
        {analysis.sections.map((s, i) => (
          <li key={s.subjectId} style={accent(i)}>
            <span className="coach-strip__swatch" aria-hidden="true" />
            {s.name}
          </li>
        ))}
        {sinks.length > 0 && (
          <li>
            <span className="coach-strip__sink-key" aria-hidden="true" />
            Time sink
          </li>
        )}
        {unused >= 60 && (
          <li>
            <span className="coach-strip__swatch coach-strip__swatch--unused" aria-hidden="true" />
            Not used
          </li>
        )}
        {plan.length > 0 && (
          <li>
            <span className="coach-strip__swatch coach-strip__swatch--review" aria-hidden="true" />
            Review
          </li>
        )}
      </ul>
    </div>
  );
}
