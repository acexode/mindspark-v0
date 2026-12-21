import { MathText } from "@/components/ui/math-text";
import { patternsWords, type PatternsReport } from "@/lib/domain/report/patterns";
import type { Audience } from "@/lib/domain/report/types";

/** Mistake patterns on the report: one line, and the confirmed ones by name. Counts and names only. */
export function ReportPatterns({ report, audience, studentName }: { report: PatternsReport; audience: Audience; studentName: string }) {
  const { title, line } = patternsWords(report, audience, studentName);
  return (
    <section className="rpt-block rpt-patterns" aria-labelledby="rpt-patterns">
      <h2 id="rpt-patterns">{title}</h2>
      <p className="rpt-teach__line">{line}</p>
      {report.working.length > 0 && (
        <ul className="rpt-teach__list">
          {report.working.map((name) => (
            <li key={name}>
              <span className="rpt-teach__name">
                <MathText text={name} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
