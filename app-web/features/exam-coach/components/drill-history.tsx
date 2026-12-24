import { drillScore, type DrillRecord } from "@/lib/domain/exam-analytics/drill";

const SHOWN = 6;
const day = (on: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${on}T00:00:00Z`));

/** Timed drills already done, newest first, in one quiet line: the day, the score and the pace.
 * Drills from before scores were kept show the pace alone. Nothing until there is one. */
export function DrillHistory({ drills, nameOf }: { drills: readonly DrillRecord[]; nameOf?: (subjectId: string) => string | undefined }) {
  if (drills.length === 0) return null;
  const older = drills.length - SHOWN;
  return (
    <div className="drill-history">
      <span id="drill-history">Timed drills done</span>
      <ol aria-labelledby="drill-history">
        {drills.slice(0, SHOWN).map((d, i) => (
          <li key={i}>
            <b>{day(d.on)}</b> {nameOf?.(d.subjectId)} {drillScore(d) && <span className="drill-history__score num">{drillScore(d)},</span>} <span className="num">{d.seconds} s a question</span>
          </li>
        ))}
        {older > 0 && <li>and {older} before that</li>}
      </ol>
    </div>
  );
}
