import Link from "next/link";
import { ReadinessTable, TestMarks } from "@/features/school-lists/components/class-parts";
import { Directory } from "@/features/school-lists/components/directory";
import { HOW_COUNTED, Sharing, SpreadKey, SubjectList } from "@/features/school-lists/components/figures";
import { requireOwnClass } from "@/lib/server/school-lists/access";
import { classTeacherView } from "@/lib/server/school-lists/learning";
import { choicesOf, listOf } from "@/lib/server/school-lists/list";

export const metadata = { title: "My class — Mindspark" };

const TABS = { list: "Class list", subjects: "Subjects", tests: "Test results", exams: "Exam readiness" } as const;
type Tab = keyof typeof TABS;

/** The class teacher's own class: the list and log-in help, and how it is doing in every subject. */
export default async function OwnClassPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<{ tab?: string }> }) {
  const pass = await requireOwnClass((await params).classId);
  const [view, students] = await Promise.all([classTeacherView(pass, pass.klass), listOf(pass, { classId: pass.klass.id })]);
  const asked = (await searchParams).tab ?? "list";
  const tabs = (Object.keys(TABS) as Tab[]).filter((t) => t !== "exams" || view?.readiness);
  const tab = tabs.find((t) => t === asked) ?? "list";
  const at = `/teach/school/${pass.klass.id}`;
  const without = students.filter((s) => s.state === "none").length;
  const waiting = students.filter((s) => s.state === "waiting").length;
  return (
    <section className="page tch">
      <header className="tch-head">
        <div>
          <h1>{choicesOf(pass)[0]!.name}</h1>
          <p>
            You&apos;re the class teacher at {pass.school.name}. {students.length} on the list{waiting > 0 && `, ${waiting} haven't logged in yet`}.
          </p>
        </div>
        {(without > 0 || waiting > 0) && (
          <Link className={tab === "list" && without > 0 ? "btn btn--primary" : "btn btn--secondary"} href={`${at}/slips`}>
            {without > 0 ? `Make ${without} log-in${without === 1 ? "" : "s"}` : "Print lost slips"}
          </Link>
        )}
      </header>
      <nav className="tch-tabs" aria-label="This class">
        {tabs.map((t) => (
          <Link key={t} href={t === "list" ? at : `${at}?tab=${t}`} aria-current={t === tab ? "page" : undefined} scroll={false}>
            {TABS[t]}
          </Link>
        ))}
      </nav>
      {tab === "list" &&
        (students.length === 0 ? (
          <div className="tch-empty">
            <h2>Nobody is on the list yet</h2>
            <p>Your school&apos;s administrator adds the students. Their names appear here as soon as that&apos;s done.</p>
          </div>
        ) : (
          <Directory students={students} classes={choicesOf(pass)} base={`${at}/students`} single />
        ))}
      {view && tab !== "list" && <Sharing sharing={view.sharing} onList={view.onList} />}
      {view && tab === "subjects" && (
        <section className="tch-section" aria-labelledby="own-subjects">
          <div className="tch-section__head">
            <h2 id="own-subjects">The class in each subject</h2>
            <SpreadKey />
          </div>
          {view.subjects.length === 0 ? <p className="sl-none">No subjects are set for this class yet.</p> : <SubjectList subjects={view.subjects} />}
          <p className="sl-quiet">Figures for the class together. Each subject&apos;s teacher can see who needs help with what. {HOW_COUNTED}</p>
        </section>
      )}
      {view && tab === "tests" && (
        <section className="tch-section" aria-labelledby="own-tests">
          <h2 id="own-tests">Average in each subject&apos;s class tests</h2>
          <TestMarks view={view} />
        </section>
      )}
      {view?.readiness && tab === "exams" && (
        <section className="tch-section" aria-labelledby="own-exams">
          <h2 id="own-exams">Ready for the final exams?</h2>
          <ReadinessTable readiness={view.readiness} />
        </section>
      )}
    </section>
  );
}
