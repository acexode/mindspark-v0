import { SealCheck } from "@phosphor-icons/react/dist/ssr";
import { teachBackWords, type TeachBackReport } from "@/lib/domain/report/teach-back";
import type { Audience } from "@/lib/domain/report/types";

/** Teach Me Back on the report: how many lessons were explained, the badges, and the best few by name. */
export function ReportTeachBack({ report, audience, studentName }: { report: TeachBackReport; audience: Audience; studentName: string }) {
  const { title, line } = teachBackWords(report, audience, studentName);
  return (
    <section className="rpt-block rpt-teach" aria-labelledby="rpt-teach">
      <h2 id="rpt-teach">{title}</h2>
      <p className="rpt-teach__line">{line}</p>
      <ul className="rpt-teach__list">
        {report.lessons.map((lesson) => (
          <li key={lesson.name}>
            <span className="rpt-teach__name">{lesson.name}</span>
            {lesson.badge && (
              <span className="rpt-teach__badge">
                <SealCheck size={14} weight="fill" aria-hidden /> Teaching Mastery
              </span>
            )}
            <span className="rpt-teach__pct" aria-label={`${lesson.best}% of key points`}>
              {lesson.best}%
            </span>
          </li>
        ))}
      </ul>
      <p className="rpt-teach__note">Percent of the lesson&apos;s key points covered at best. A badge needs 80% or more with nothing incorrect.</p>
    </section>
  );
}
