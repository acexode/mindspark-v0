import Link from "next/link";
import { NotReadyYet } from "@/features/school-results/components/not-ready";
import { plural } from "@/lib/domain/classes/labels";
import { STAGE_WORDS } from "@/lib/domain/school-results/progress";
import { requireTeaching } from "@/lib/server/classes/require-teacher";
import { teacherResults, type SubjectToMark, type TeacherResults } from "@/lib/server/school-results/view";

export const metadata = { title: "Results — Mindspark" };

/** Everything a teacher has to do about results: marks to enter, and their own class's comments. */
export default async function TeacherResultsPage() {
  const { teacher } = await requireTeaching();
  const schools = await teacherResults(teacher.id);
  return (
    <section className="page tch">
      <header className="tch-head">
        <div>
          <h1>Results</h1>
          {schools.length === 1 && schools[0]!.term && <p>{schools[0]!.term}</p>}
        </div>
      </header>
      {schools.length === 0 && (
        <div className="tch-empty">
          <h2>You have no results to enter</h2>
          <p>When your school&apos;s administrator says which classes and subjects you teach, you enter their marks here.</p>
        </div>
      )}
      {schools.map((s) => (
        <OneSchool key={s.schoolId} s={s} many={schools.length > 1} />
      ))}
    </section>
  );
}

function OneSchool({ s, many }: { s: TeacherResults; many: boolean }) {
  return (
    <>
      {many && (
        <h2 className="res-school">
          {s.school}
          <span>{s.term}</span>
        </h2>
      )}
      {s.notReady && <NotReadyYet why={s.notReady} admin={false} />}
      {s.late.length > 0 && (
        <section className="tch-section" aria-label="From an earlier term">
          <h2>Not handed in from an earlier term</h2>
          <Subjects list={s.late} words={s.late.map((l) => l.term)} />
        </section>
      )}
      {s.own.length > 0 && !s.notReady && (
        <section className="tch-section" aria-label="Your own class">
          <h2>{s.own.length === 1 ? "Your own class" : "Your own classes"}</h2>
          <div className="sch-tablewrap">
            <table className="sch-table sch-table--links sch-table--stack">
              <thead>
                <tr>
                  <th scope="col">Class</th>
                  <th scope="col">Comments</th>
                  <th scope="col">Subjects handed in</th>
                  <th scope="col">Now</th>
                </tr>
              </thead>
              <tbody>
                {s.own.map((c) => (
                  <tr key={c.classId}>
                    <th scope="row">{c.sheetId ? <Link href={`/teach/results/${c.sheetId}`}>{c.className}</Link> : c.className}</th>
                    <td data-label="Comments" className="num">
                      {c.comments} of {c.students} written
                    </td>
                    <td data-label="Subjects handed in" className="num">
                      {c.handedIn} of {c.subjects}
                    </td>
                    <td data-label="Now">
                      <span className="tch-tag" data-state={c.stage === "published" ? "closed" : c.stage === "approved" || c.stage === "ready" ? "open" : "draft"}>
                        {STAGE_WORDS[c.stage]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {s.marks.length > 0 && (
        <section className="tch-section" aria-label="Marks to enter">
          <h2>Subjects you teach</h2>
          <Subjects list={s.marks} />
        </section>
      )}
    </>
  );
}

function Subjects({ list, words }: { list: SubjectToMark[]; words?: string[] }) {
  return (
    <div className="sch-tablewrap">
      <table className="sch-table sch-table--links sch-table--stack">
        <thead>
          <tr>
            <th scope="col">Subject</th>
            <th scope="col">Marks</th>
            <th scope="col">Now</th>
          </tr>
        </thead>
        <tbody>
          {list.map((m, i) => (
            <tr key={`${m.sheetId}${m.key}`}>
              <th scope="row">
                <Link href={`/teach/results/${m.sheetId}/${encodeURIComponent(m.key)}`}>
                  {m.name}, {m.className}
                </Link>
                {words && <span>{words[i]}</span>}
              </th>
              <td data-label="Marks" className="num" data-empty={m.taking === 0 || undefined}>
                {m.taking === 0 ? `None yet, ${plural(m.students, "student")}` : `${m.complete} of ${m.students} complete`}
              </td>
              <td data-label="Now">
                <span className="tch-tag" data-state={m.published ? "closed" : m.handedIn ? "open" : "draft"}>
                  {m.published ? "Published" : m.handedIn ? "Handed in" : m.taking === 0 ? "Not started" : "To hand in"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
