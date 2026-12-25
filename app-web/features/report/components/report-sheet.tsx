import { narrate } from "@/lib/domain/report/narrative";
import { startingPointsLine } from "@/lib/domain/report/starting-points";
import type { Audience, ReportData, SchoolBranding } from "@/lib/domain/report/types";
import { ReportExams } from "./report-exams";
import { ReportTeachBack } from "./report-teach-back";
import { ReportPatterns } from "./report-patterns";

const MAX_SUBJECT_ROWS = 12;

const STATE_LABEL: Record<string, string> = {
  not_started: "Not started",
  exploring: "Exploring",
  developing: "Developing",
  proficient: "Proficient",
  mastered: "Mastered",
};

const longDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

function Kpi({ label, value, unit }: { label: string; value: string | number; unit?: string }) {
  return (
    <div className="rpt-kpi">
      <dt>{label}</dt>
      <dd>
        {value}
        {unit && <span>{unit}</span>}
      </dd>
    </div>
  );
}

/** One A4 page: who, how they are doing, what to do next. The same markup is the screen view and the print. */
export function ReportSheet({ data, audience, school }: { data: ReportData; audience: Audience; school: SchoolBranding | null }) {
  const { headline, lines } = narrate(data, audience);
  const shown = data.subjects.slice(0, MAX_SUBJECT_ROWS);
  const hidden = data.subjects.length - shown.length;
  const noun = data.undergraduate ? "Course" : "Subject";
  const started = startingPointsLine(data.startingPoints ?? [], audience);
  const maxWeek = Math.max(1, ...(data.activity?.weeks ?? []).map((w) => w.answered));

  return (
    <article className="rpt-sheet" data-audience={audience}>
      <header className="rpt-head">
        <div className="rpt-school-id">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL the student chose */}
          {school?.logo && <img src={school.logo} alt="" className="rpt-logo" />}
          <span className="rpt-school-name">{school?.name ?? "Mindspark"}</span>
        </div>
        <p className="rpt-head__kind">Progress report · {longDate(data.today)}</p>
      </header>

      <section className="rpt-who" aria-labelledby="rpt-name">
        <h1 id="rpt-name">{data.studentName || "Student"}</h1>
        <p className="rpt-who__meta">
          {data.classLabel} · {data.levelLabel}
        </p>
        <p className="rpt-lead">{headline}</p>
        {started && (
          <p className="rpt-results">
            <b>{audience === "parent" ? "Where they started" : "Where you started"}</b> {started}
          </p>
        )}
        {data.schoolResults && (
          <p className="rpt-results">
            <b>School results</b> {data.schoolResults}
          </p>
        )}
        {data.vivas && (
          <p className="rpt-results">
            <b>{data.undergraduate ? "Viva practice" : "Interview practice"}</b> {data.vivas}
          </p>
        )}
      </section>

      <dl className="rpt-kpis">
        <Kpi label="Overall mastery" value={data.overall} unit="%" />
        <Kpi label="Questions answered" value={data.answeredTotal.toLocaleString("en")} />
        {data.studyHours !== null ? <Kpi label="Hours studied" value={data.studyHours} /> : data.activity && <Kpi label="Days studied, last 30" value={data.activity.activeDays} unit="/30" />}
        {data.streak !== null && <Kpi label="Day streak" value={data.streak} />}
      </dl>

      <div className="rpt-cols">
        <div className="rpt-main">
          <section className="rpt-block" aria-labelledby="rpt-mastery">
            <h2 id="rpt-mastery">Mastery by {noun.toLowerCase()}</h2>
            {shown.length === 0 ? (
              <p className="rpt-empty">No {noun.toLowerCase()}s chosen yet.</p>
            ) : (
              <ul className="rpt-bars">
                {shown.map((s) => (
                  <li key={s.id} style={{ ["--s" as string]: s.accent }}>
                    <span className="rpt-bars__name">{s.name}</span>
                    <span className="rpt-bars__pct">{s.answered > 0 ? `${s.mastery}%` : "–"}</span>
                    <span className="rpt-bars__track" role="img" aria-label={`${s.mastery}%`}>
                      <span style={{ width: `${Math.max(s.mastery, s.answered > 0 ? 2 : 0)}%` }} />
                    </span>
                    <span className="rpt-bars__note">{s.answered > 0 ? `${STATE_LABEL[s.state]} · ${s.answered} answered` : "Not started"}</span>
                  </li>
                ))}
              </ul>
            )}
            {hidden > 0 && <p className="rpt-more">and {hidden} more {noun.toLowerCase()}{hidden === 1 ? "" : "s"} not shown</p>}
          </section>
          {data.teachBack && <ReportTeachBack report={data.teachBack} audience={audience} studentName={data.studentName} />}
        </div>

        <div className="rpt-side">
          <section className="rpt-block" aria-labelledby="rpt-notes">
            <h2 id="rpt-notes">{audience === "parent" ? "Summary" : "What stands out"}</h2>
            <ul className="rpt-notes">
              {lines.map((line, i) => (
                <li key={i} data-kind={line.kind}>
                  {line.text}
                </li>
              ))}
            </ul>
          </section>

          {data.focus.length > 0 && (
            <section className="rpt-block" aria-labelledby="rpt-focus">
              <h2 id="rpt-focus">{audience === "parent" ? "Topics to support" : "Work on next"}</h2>
              <ol className="rpt-focus">
                {data.focus.map((t) => (
                  <li key={`${t.subjectName}-${t.topicName}`}>
                    <span>
                      <b>{t.topicName}</b>
                      <i>{t.subjectName}</i>
                    </span>
                    <span className="rpt-focus__pct">{t.mastery}%</span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {data.patterns && <ReportPatterns report={data.patterns} audience={audience} studentName={data.studentName} />}

          {data.activity && (
            <section className="rpt-block" aria-labelledby="rpt-weeks">
              <h2 id="rpt-weeks">Questions per week</h2>
              <ul className="rpt-weeks">
                {data.activity.weeks.map((w) => (
                  <li key={w.label}>
                    <span className="rpt-weeks__bar" style={{ height: `${Math.round((w.answered / maxWeek) * 100)}%` }} />
                    <b>{w.answered}</b>
                    <i>{w.label}</i>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>

      <ReportExams utme={data.utme} ssce={data.ssce} audience={audience} />

      <footer className="rpt-foot">
        <span>Mastery counts every lesson in the syllabus, so it starts low and climbs as more are practised. It falls a little with wrong answers. Exam figures are estimates, not results.</span>
        <span>
          Generated by Mindspark on {longDate(data.today)}
          {data.importedAt ? `. Includes progress brought from another device on ${longDate(data.importedAt.slice(0, 10))}` : ""}
        </span>
      </footer>
    </article>
  );
}
