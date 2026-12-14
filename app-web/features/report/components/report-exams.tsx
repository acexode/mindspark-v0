import type { Audience, SsceReport, UtmeReport } from "@/lib/domain/report/types";

function UtmeBlock({ utme, audience }: { utme: UtmeReport; audience: Audience }) {
  const pct = (n: number) => `${Math.min(100, Math.max(0, (n / utme.outOf) * 100))}%`;
  return (
    <section className="rpt-block rpt-exam" aria-labelledby="rpt-utme">
      <h2 id="rpt-utme">JAMB UTME estimate</h2>
      {utme.enough ? (
        <>
          <p className="rpt-exam__figure">
            <b>
              {utme.low}–{utme.high}
            </b>
            <span> out of {utme.outOf}, most likely about {utme.mid}</span>
          </p>
          <div className="rpt-range" role="img" aria-label={`Estimated ${utme.low} to ${utme.high} out of ${utme.outOf}`}>
            <span className="rpt-range__band" style={{ left: pct(utme.low), width: `calc(${pct(utme.high)} - ${pct(utme.low)})` }} />
            <span className="rpt-range__mid" style={{ left: pct(utme.mid) }} />
          </div>
          <ul className="rpt-exam__subjects">
            {utme.subjects.map((s) => (
              <li key={s.name}>
                <span>{s.name}</span>
                <b>
                  {s.low}–{s.high}
                </b>
                <i>/100</i>
              </li>
            ))}
          </ul>
          <p className="rpt-exam__note">
            Based on {utme.evidence} answers. {utme.daysToExam > 0 ? `${utme.daysToExam} days to the exam. ` : ""}
            {audience === "parent" ? "A wider range means less practice so far." : "It narrows as you practise more."}
          </p>
        </>
      ) : (
        <p className="rpt-empty">
          Not enough answers yet for an honest estimate ({utme.evidence} so far; about 20 are needed). Practice questions and a diagnostic will fill this in.
        </p>
      )}
    </section>
  );
}

function SsceBlock({ ssce }: { ssce: SsceReport }) {
  return (
    <section className="rpt-block rpt-exam" aria-labelledby="rpt-ssce">
      <h2 id="rpt-ssce">WAEC and NECO objective practice</h2>
      <ul className="rpt-exam__subjects">
        {ssce.subjects.map((s) => (
          <li key={s.name}>
            <span>{s.name}</span>
            {s.enough ? (
              <>
                <b>{s.percent}%</b>
                <i>{s.credit ? `${s.grade}, a credit` : s.grade}</i>
              </>
            ) : (
              <i className="rpt-exam__early">too early ({s.answered} answered)</i>
            )}
          </li>
        ))}
      </ul>
      <p className="rpt-exam__note">Objective paper only. The theory paper is marked separately and carries most of the grade.</p>
    </section>
  );
}

export function ReportExams({ utme, ssce, audience }: { utme: UtmeReport | null; ssce: SsceReport | null; audience: Audience }) {
  if (!utme && !ssce) return null;
  return (
    <div className="rpt-exams">
      {utme && <UtmeBlock utme={utme} audience={audience} />}
      {ssce && <SsceBlock ssce={ssce} />}
    </div>
  );
}
