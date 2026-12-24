import type { SsceReport, UtmeReport } from "@/lib/domain/report/types";
import { plural } from "@/lib/domain/family/words";

/** Exam readiness, only for exams the child is preparing for here. A figure appears once there are enough answers behind it. */
export function Exams({ utme, ssce, name }: { utme: UtmeReport | null; ssce: SsceReport | null; name: string }) {
  const graded = ssce?.subjects.filter((s) => s.enough) ?? [];
  const early = ssce?.subjects.filter((s) => !s.enough) ?? [];
  if (!utme && !ssce?.subjects.length) return null;
  return (
    <section className="fam-section">
      <h2>Exams</h2>
      {utme && (
        <div className="fam-exam">
          <h3>UTME{utme.daysToExam > 0 && `, in ${plural(utme.daysToExam, "day")}`}</h3>
          {utme.enough ? (
            <p>
              From practice so far, {name} is heading for <b>{`${utme.low} to ${utme.high}`}</b> out of {utme.outOf}. This is an estimate, and it moves as they practise.
            </p>
          ) : (
            <p>{name} has started. An estimate shows here once they&apos;ve answered more questions.</p>
          )}
        </div>
      )}
      {ssce && ssce.subjects.length > 0 && (
        <div className="fam-exam">
          <h3>WAEC and NECO</h3>
          {graded.length > 0 && (
            <>
              <p>The grade each subject is heading for, from practice so far.</p>
              <ul className="fam-list">
                {graded.map((s) => (
                  <li key={s.name} className="fam-list__row">
                    <span>{s.name}</span>
                    <b>{s.grade}</b>
                  </li>
                ))}
              </ul>
            </>
          )}
          {early.length > 0 && <p>Too early to say for {early.map((s) => s.name).join(", ")}.</p>}
        </div>
      )}
    </section>
  );
}
