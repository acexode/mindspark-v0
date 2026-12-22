import Link from "next/link";
import type { CSSProperties } from "react";
import { CheckCircle, Timer } from "@phosphor-icons/react/dist/ssr";
import type { PacingDrill } from "@/lib/domain/exam-analytics/pacing";

interface Props {
  drill: PacingDrill;
  subjectName: string;
  accent: string;
  href: string;
  /** Where the paper it came from can be reviewed. */
  reviewHref?: string;
}

/**
 * The coach's timed drill, offered as one item of the study plan when the latest timed paper showed pacing trouble.
 * Advisory like the rest of the plan: it says why, and the student can leave it.
 */
export function DrillPlanItem({ drill, subjectName, accent, href, reviewHref }: Props) {
  if (drill.doneToday) {
    return (
      <div className="drill-item subject is-done" style={{ "--s": accent } as CSSProperties}>
        <span className="drill-item__icon" aria-hidden="true">
          <CheckCircle size={20} weight="fill" />
        </span>
        <div className="drill-item__copy">
          <span className="drill-item__kicker">Timed drill · {subjectName} · done today</span>
          <b>
            {drill.count} questions at {drill.seconds} seconds each
          </b>
          <p>Your next timed paper will show whether the pace has moved. Until then, one drill a day is plenty.</p>
        </div>
        <div className="drill-item__go">
          <Link className="btn btn--ghost btn--sm" href={href}>
            Another round
          </Link>
        </div>
      </div>
    );
  }
  return (
    <div className="drill-item subject" style={{ "--s": accent } as CSSProperties}>
      <span className="drill-item__icon" aria-hidden="true">
        <Timer size={20} weight="duotone" />
      </span>
      <div className="drill-item__copy">
        <span className="drill-item__kicker">Timed drill · {subjectName}</span>
        <b>
          {drill.count} questions at {drill.seconds} seconds each
        </b>
        <p>
          {drill.reason}{" "}
          {reviewHref ? (
            <Link href={`${reviewHref}?tab=coach`} className="drill-item__why">
              See the coach
            </Link>
          ) : null}
        </p>
      </div>
      <div className="drill-item__go">
        <span className="drill-item__time num">About {drill.minutes} min</span>
        <Link className="btn btn--secondary btn--sm" href={href}>
          Start the drill
        </Link>
      </div>
    </div>
  );
}
