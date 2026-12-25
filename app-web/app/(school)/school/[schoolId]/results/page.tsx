import Link from "next/link";
import { NotReadyYet } from "@/features/school-results/components/not-ready";
import { PublishAllButton } from "@/features/school-results/components/sheet/decide";
import { TermPicker } from "@/features/school-results/components/term-picker";
import { STAGE_WORDS } from "@/lib/domain/school-results/progress";
import { schoolResults, type ClassResults } from "@/lib/server/school-results/view";
import { requireSchool } from "@/lib/server/schools/access";

export const metadata = { title: "Results — Mindspark" };

interface Props {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<{ year?: string; term?: string }>;
}

/** Where every class stands. Approved classes are published from here together, or each from its own page. */
export default async function ResultsPage({ params, searchParams }: Props) {
  const pass = await requireSchool((await params).schoolId, "admin");
  const at = `/school/${pass.school.id}`;
  const q = await searchParams;
  const asked = q.year && /^\d$/.test(q.term ?? "") ? { year: q.year.slice(0, 20), term: Number(q.term) } : undefined;
  const view = await schoolResults(pass, asked);
  const approved = view.classes.filter((c) => c.stage === "approved");
  return (
    <section className="page tch sch">
      <header className="tch-head">
        <div>
          <h1>Results</h1>
          {view.term && (
            <p>
              {view.term.words}. {summary(view.classes)}
            </p>
          )}
        </div>
        {approved.length > 0 && <PublishAllButton sheets={approved.map((c) => ({ id: c.sheetId!, name: c.className }))} />}
      </header>
      {pass.school.status !== "approved" ? (
        <p className="sch-none">Results open once we&apos;ve phoned the school and approved it.</p>
      ) : view.notReady ? (
        <NotReadyYet why={view.notReady} schoolId={pass.school.id} admin />
      ) : view.classes.length === 0 ? (
        <div className="tch-empty">
          <h2>There are no classes yet</h2>
          <p>Add the classes and say who teaches what. Each class&apos;s results then appear here.</p>
          <Link className="btn btn--primary" href={`${at}/classes/new`}>
            Add classes
          </Link>
        </div>
      ) : (
        <>
          {view.others.length > 0 && view.term && <TermPicker at={`${at}/results`} now={view.term} others={view.others} />}
          <div className="sch-tablewrap">
            <table className="sch-table sch-table--links sch-table--stack res-classes">
              <thead>
                <tr>
                  <th scope="col">Class</th>
                  <th scope="col">Class teacher</th>
                  <th scope="col">Subjects handed in</th>
                  <th scope="col">Comments</th>
                  <th scope="col">Now</th>
                </tr>
              </thead>
              <tbody>
                {view.classes.map((c) => (
                  <tr key={c.classId}>
                    <th scope="row">{c.sheetId ? <Link href={`${at}/results/${c.sheetId}`}>{c.className}</Link> : c.className}</th>
                    <td data-label="Class teacher" data-empty={!c.classTeacher || undefined}>
                      {c.classTeacher ?? "Nobody yet"}
                    </td>
                    {c.sheetId ? <Progress c={c} /> : <td colSpan={3} data-label="Results" data-empty>{view.term?.now ? <>No way of marking is set for this class. <Link className="res-over" href={`${at}/settings?tab=results`}>Set it</Link></> : "None for this term"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

function Progress({ c }: { c: ClassResults }) {
  const part = c.subjects === 0 ? 0 : Math.round((c.handedIn / c.subjects) * 100);
  return (
    <>
      <td data-label="Subjects handed in">
        {c.subjects === 0 ? (
          <span data-empty>No subjects yet</span>
        ) : (
          <span className="sch-cover">
            <i style={{ "--part": `${part}%` } as React.CSSProperties} aria-hidden />
            {c.handedIn} of {c.subjects}
          </span>
        )}
      </td>
      <td data-label="Comments" className="num">
        {c.stage === "published" ? "On the cards" : `${c.comments} of ${c.students}`}
      </td>
      <td data-label="Now">
        <span className="tch-tag" data-state={c.stage === "published" ? "closed" : c.stage === "approved" || c.stage === "ready" ? "open" : "draft"}>
          {STAGE_WORDS[c.stage]}
        </span>
      </td>
    </>
  );
}

function summary(classes: ClassResults[]): string {
  const n = (stage: ClassResults["stage"]) => classes.filter((c) => c.stage === stage).length;
  const published = n("published");
  if (published === classes.length) return "Every class is published.";
  const said = [n("ready") > 0 && `${n("ready")} ready to approve`, n("approved") > 0 && `${n("approved")} approved`, `${published} of ${classes.length} classes published`].filter(Boolean).join(", ");
  return `${said}.`;
}
