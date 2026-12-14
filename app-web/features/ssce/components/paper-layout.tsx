import type { SsceExamSubject } from "@/lib/content/ssce-schema";

/** How the real exam is laid out for this subject: the objective paper, the theory paper and anything else. */
export function PaperLayout({ exam }: { exam: SsceExamSubject }) {
  const { objective, theory } = exam;
  return (
    <section className="utme-section" aria-labelledby="layout-title">
      <div className="utme-section__head">
        <h2 id="layout-title">How the exam is set</h2>
        <p>{exam.layoutChecked ? "From the WAEC syllabus" : "Our reading of the WAEC syllabus. Your exam timetable has the final word."}</p>
      </div>
      <div className="card ssce-layout">
        <div className="ssce-layout__paper">
          <span className="ssce-layout__tag">{objective.paper}</span>
          <h3>Objective</h3>
          <p className="ssce-layout__facts num">
            <b>{objective.questionCount}</b> questions <span aria-hidden="true">·</span> <b>{objective.minutes}</b> min
          </p>
          <p>Four options each. Answer every one: a wrong answer loses nothing.</p>
        </div>
        <div className="ssce-layout__paper">
          <span className="ssce-layout__tag">{theory.paper}</span>
          <h3>Theory</h3>
          <p className="ssce-layout__facts num">
            <b>{theory.minutes}</b> min
          </p>
          <ul className="ssce-layout__sections">
            {theory.sections.map((s) => (
              <li key={s.label}>
                <b>{s.label}</b>
                <span className="num">
                  {s.answer === s.set ? `Answer all ${s.set}` : `Answer ${s.answer} of ${s.set}`}
                </span>
                {s.note && <small>{s.note}</small>}
              </li>
            ))}
          </ul>
        </div>
        {exam.otherPapers.map((p) => (
          <div className="ssce-layout__paper ssce-layout__paper--other" key={p.paper}>
            <span className="ssce-layout__tag">{p.paper}</span>
            <h3>{p.name}</h3>
            <p>{p.note}</p>
          </div>
        ))}
        {exam.necoNote && <p className="ssce-layout__neco">NECO: {exam.necoNote}</p>}
      </div>
    </section>
  );
}
