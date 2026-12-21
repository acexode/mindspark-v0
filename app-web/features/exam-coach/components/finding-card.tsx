import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, ArrowsClockwise, BatteryLow, CheckCircle, CircleDashed, Crosshair, HourglassMedium, Lightning, Target } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import type { FindingKind } from "@/lib/domain/exam-analytics/types";
import { formatMarks, type DrillSuggestion, type Unit } from "@/lib/domain/exam-analytics/wording";
import type { CoachFinding, CoachSubject } from "@/lib/server/exams/coach";

const KIND: Record<FindingKind, { label: string; icon: Icon }> = {
  rushed: { label: "Pace", icon: Lightning },
  changes: { label: "Changed answers", icon: ArrowsClockwise },
  fatigue: { label: "Stamina", icon: BatteryLow },
  sinks: { label: "Time sinks", icon: HourglassMedium },
  "skipped-strengths": { label: "Strong topics left blank", icon: Target },
  blanks: { label: "Blanks", icon: CircleDashed },
  avoidable: { label: "Avoidable slips", icon: Crosshair },
};

interface Props {
  finding: CoachFinding;
  rank: number;
  subject?: CoachSubject;
  unit: Unit;
  drillHref?: (drill: DrillSuggestion) => string | null;
}

/** One finding: the marks it is worth, large; what happened; and one thing to do about it. */
export function FindingCard({ finding, rank, subject, unit, drillHref }: Props) {
  const { copy } = finding;
  const kind = KIND[finding.kind];
  const Glyph = finding.tone === "keep" ? CheckCircle : kind.icon;
  const href = copy.drill && drillHref ? drillHref(copy.drill) : null;
  const marks = formatMarks(finding.marksAtStake);
  return (
    <article className="coach-finding" data-tone={finding.tone} data-top={rank === 1 || undefined} style={subject ? ({ "--s": subject.accent } as CSSProperties) : undefined} aria-labelledby={`finding-${rank}`}>
      <div className="coach-finding__stake">
        <b className="num">{finding.marksAtStake > 0 ? marks : "–"}</b>
        <span>{finding.tone === "keep" ? `${unit.many} it earned` : `${finding.marksAtStake === 1 ? unit.one : unit.many} at stake`}</span>
      </div>
      <div className="coach-finding__body">
        <span className="coach-finding__kicker">
          <Glyph size={16} weight="bold" aria-hidden="true" />
          {kind.label}
          {subject && (
            <>
              <span aria-hidden="true">·</span>
              <span className="coach-finding__subject">{subject.name}</span>
            </>
          )}
        </span>
        <h3 id={`finding-${rank}`}>{copy.title}</h3>
        <p className="coach-finding__text">{copy.body}</p>
        <div className="coach-finding__action">
          <ArrowRight size={16} weight="bold" aria-hidden="true" />
          <p>{copy.action}</p>
          {href && (
            <Link className="btn btn--secondary btn--sm" href={href}>
              Start this drill
            </Link>
          )}
        </div>
        <details className="coach-finding__why">
          <summary>How this was worked out</summary>
          <p>{finding.reason}</p>
        </details>
      </div>
    </article>
  );
}
