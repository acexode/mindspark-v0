import Link from "next/link";
import { ReadinessTable, TestMarks } from "@/features/school-lists/components/class-parts";
import { Directory } from "@/features/school-lists/components/directory";
import { HOW_COUNTED, Sharing, SpreadKey, SubjectList } from "@/features/school-lists/components/figures";
import { RegisterView } from "@/features/school-days/components/register-view";
import { examPrepEligible } from "@/lib/server/exams/access";
import { requireOwnClass } from "@/lib/server/school-lists/access";
import { classTeacherView } from "@/lib/server/school-lists/learning";
import { choicesOf, listOf } from "@/lib/server/school-lists/list";

export const metadata = { title: "My class — Mindspark" };

const TABS = { list: "Class list", register: "Register", subjects: "Subjects", tests: "Test results", exams: "Exam readiness" } as const;
type Tab = keyof typeof TABS;

/** The class teacher's own class: the list and log-in help, and how it is doing in every subject. */
export default async function OwnClassPage({ params, searchParams }: { params: Promise<{ classId: string }>; searchParams: Promise<{ tab?: string; day?: string; show?: string }> }) {
  const pass = await requireOwnClass((await params).classId);
  const asked = await searchParams;
  const tabs = (Object.keys(TABS) as Tab[]).filter((t) => t !== "exams" || examPrepEligible({ educationLevel: "secondary", classLevel: pass.klass.level }));
  const tab = tabs.find((t) => t === asked.tab) ?? "list";
  // The register is opened every morning on a phone, and needs none of the figures the other tabs are made of.
  const [view, students] = await Promise.all([tab === "subjects" || tab === "tests" || tab === "exams" ? classTeacherView(pass, pass.klass) : null, listOf(pass, { classId: pass.klass.id })]);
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
        {tab !== "register" && (without > 0 || waiting > 0) && (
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
      {tab === "register" && <RegisterView pass={pass} at={`${at}?tab=register&`} asked={asked} />}
      {tab === "list" &&
        (students.length === 0 ? (
          <div className="tch-empty">
            <h2>Nobody is on the list yet</h2>
            <p>Your school&apos;s administrator adds the students. Their names appear here as soon as that&apos;s done.</p>
          </div>
        ) : (
          <Directory students={students} classes={choicesOf(pass)} base={`${at}/students`} single />
        ))}
      {view && <Sharing sharing={view.sharing} onList={view.onList} />}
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
