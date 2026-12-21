import type { CSSProperties, ReactNode } from "react";
import { ClockCountdown, Compass } from "@phosphor-icons/react/dist/ssr";
import type { DrillSuggestion } from "@/lib/domain/exam-analytics/wording";
import type { CoachView } from "@/lib/server/exams/coach";
import { FindingCard } from "./finding-card";
import { TimePlanTable } from "./time-plan-table";
import { TimeStrip } from "./time-strip";

interface Props {
  view: CoachView;
  /** Where a finding's timed drill opens; null or absent when drills are not available for this exam. */
  drillHref?: (drill: DrillSuggestion) => string | null;
  /** The optional AI-written paragraph, shown under the headline. */
  summary?: ReactNode;
  /** "Since your last mocks", shown after the findings. */
  trend?: ReactNode;
}

const mins = (s: number) => Math.round(s / 60);

/** The Coach tab: one headline, the findings that cost the most, and where the time went. */
export function CoachPanel({ view, drillHref, summary, trend }: Props) {
  const { analysis, findings, headline, unit, subjects, score } = view;
  const pctOf = (n: number) => Math.max(0, Math.min(100, (n / Math.max(1, score.max)) * 100));
  return (
    <div className="coach">
      <section className="card coach-head" aria-labelledby="coach-title">
        <div className="coach-head__copy">
          <span className="utme-card__kicker">
            <Compass size={16} weight="bold" aria-hidden="true" /> Your coach
          </span>
          <h2 id="coach-title">{headline.line}</h2>
          {analysis.hasEvents ? (
            <p>
              Read from how you sat this paper: {mins(analysis.secondsUsed)} of {mins(analysis.secondsAllowed)} minutes used, every answer and every change. None of it changes your score.
            </p>
          ) : (
            <p>
              This paper was sat before Mindspark began noting how you use your time, so there is no timing here. From your next {analysis.sections.length > 1 ? "mock" : "paper"}, the coach will show where the minutes went, which answers came too fast and which changes cost you marks.
            </p>
          )}
        </div>
        <div className="coach-head__stat" style={{ "--p": pctOf(score.value), "--t": score.target === null ? 0 : pctOf(score.target) } as CSSProperties}>
          <span className="coach-head__stat-label">This paper</span>
          <b className="num">
            {score.value}
            <small>/ {score.max}</small>
          </b>
          <div className="coach-meter" role="img" aria-label={`${score.value} of ${score.max}${score.target === null ? "" : `; ${score.targetShort}`}`}>
            <span className="coach-meter__fill" />
            {score.target !== null && <span className="coach-meter__target" />}
          </div>
          <span className="coach-head__stat-target">{score.target === null ? "Targets come after a full mock" : score.targetShort}</span>
        </div>
      </section>

      {summary}

      {analysis.capped && <p className="banner banner--info">This paper had an unusual amount of going back and forth, so timing after a point was not recorded. The findings use what was.</p>}

      {findings.length > 0 && (
        <section className="utme-section" aria-labelledby="findings-title">
          <div className="utme-section__head">
            <h2 id="findings-title">{analysis.hasEvents ? "What to change first" : "From your answers alone"}</h2>
            <p>Ranked by the {unit.many} each is worth</p>
          </div>
          <ol className="coach-findings">
            {findings.map((f, i) => (
              <li key={f.kind}>
                <FindingCard finding={f} rank={i + 1} subject={subjects.find((s) => s.subjectId === f.subjectId)} unit={unit} drillHref={drillHref} />
              </li>
            ))}
          </ol>
        </section>
      )}

      {analysis.hasEvents && findings.length === 0 && (
        <p className="card coach-empty">Nothing in how you used your time cost you {unit.many} on this paper. Keep the same pace next time and put your practice into the topics on the Results tab.</p>
      )}

      {trend}

      {analysis.hasEvents && (
        <section className="utme-section" aria-labelledby="time-title">
          <div className="utme-section__head">
            <h2 id="time-title">Where your time went</h2>
            <p>
              <ClockCountdown size={14} weight="bold" aria-hidden="true" /> {mins(analysis.secondsUsed)} of {mins(analysis.secondsAllowed)} minutes
            </p>
          </div>
          <div className="card coach-time">
            <TimeStrip analysis={analysis} subjects={subjects} />
            {analysis.plan && <TimePlanTable plan={analysis.plan} subjects={subjects} />}
          </div>
        </section>
      )}
    </div>
  );
}
