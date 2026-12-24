import type { ClassTeacherView, ClassTotals } from "@/lib/server/school-lists/learning";

/** Each student's average in this class's tests. The class teacher only. */
export function TestMarks({ view }: { view: ClassTeacherView }) {
  const tested = view.subjects.map((s, i) => ({ ...s, i })).filter((s) => s.tests.given > 0);
  if (tested.length === 0) return <p className="sl-none">No class test has closed yet. When one does, each student&apos;s average in it shows here.</p>;
  return (
    <div className="tch-scroll" tabIndex={0} role="region" aria-label="Averages in class tests">
      <table className="sl-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            {tested.map((s) => (
              <th scope="col" key={s.key} className="num">
                {s.subject}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.marks.map((m, n) => (
            <tr key={n}>
              <th scope="row">{m.name}</th>
              {tested.map((s) => (
                <td key={s.key} className="num" data-low={(m.averages[s.i] ?? 100) < 40 || undefined}>
                  {m.averages[s.i] === null ? <span className="sl-blank">–</span> : `${m.averages[s.i]}%`}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Final-exam readiness in the exam classes: a student with too few answers has words, not a figure. */
export function ReadinessTable({ readiness }: { readiness: NonNullable<ClassTeacherView["readiness"]> }) {
  if (readiness.length === 0) return <p className="sl-none">Nobody in this class has agreed to share their learning yet.</p>;
  if (readiness.every((r) => !r.entrance && !r.final)) return <p className="sl-none">Nobody has practised enough for their final exams to say yet. A likely score shows here after about twenty answers in Exam prep.</p>;
  const few = <span className="sl-blank">Too few answers</span>;
  return (
    <>
      <div className="tch-scroll" tabIndex={0} role="region" aria-label="Exam readiness">
        <table className="sl-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">University entrance, likely score</th>
              <th scope="col">School-leaving subjects at credit now</th>
            </tr>
          </thead>
          <tbody>
            {readiness.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.name}</th>
                <td className="num-left">{r.entrance ? `${r.entrance.low} to ${r.entrance.high} of ${r.entrance.outOf}` : few}</td>
                <td className="num-left">{r.final ? `${r.final.credits} of the ${r.final.subjects} practised enough` : few}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="sl-quiet">Worked out from exam practice in Mindspark. It is a guide to what to work on, not a promise of a grade.</p>
    </>
  );
}

export function ReadinessTotals({ readiness }: { readiness: NonNullable<ClassTotals["readiness"]> }) {
  const { entrance, final } = readiness;
  if (!entrance && !final) return <p className="sl-none">Fewer than three students have practised enough for their final exams to give a figure.</p>;
  return (
    <ul className="sl-facts">
      {entrance && (
        <li>
          University entrance: about <b>{entrance.average}</b> of {entrance.outOf} on average, from {entrance.students} students.
        </li>
      )}
      {final && (
        <li>
          School-leaving exams: <b>{final.fiveCredits}</b> of {final.students} students are at credit in five subjects or more now.
        </li>
      )}
    </ul>
  );
}
