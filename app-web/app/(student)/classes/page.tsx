import Link from "next/link";
import { ClassesGate } from "@/features/classes/components/student/classes-gate";
import { CodeForm } from "@/features/classes/components/student/code-form";
import { TestRows } from "@/features/classes/components/student/test-rows";
import { classStudentAccess } from "@/lib/server/classes/access";
import { countClosedTests } from "@/lib/server/classes/settle";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { myClasses } from "@/lib/server/classes/sitting";

export const metadata = { title: "Classes — Mindspark" };

const SHOWN = 4;

export default async function ClassesPage() {
  const access = await classStudentAccess();
  if (!access.ok) return <ClassesGate />;
  const now = Date.now();
  await countClosedTests(access.profileId, now);
  const classes = await myClasses(access.profileId, now);

  return (
    <section className="page cls">
      <header className="cls-head">
        <h1>{classes.length === 0 ? "Join your teacher's class" : "Classes"}</h1>
        {classes.length === 0 && <p>Your teacher gives you a code, usually on the board. Once you&apos;re in, the tests they set show up here and on your home page.</p>}
      </header>

      {classes.length === 0 && <CodeForm />}

      {classes.map(({ face, tests }) => (
        <section key={face.id} className="cls-class" aria-labelledby={`class-${face.id}`}>
          <div className="cls-class__head">
            <div>
              <h2 id={`class-${face.id}`}>
                <Link href={`/classes/${face.id}`}>{face.name}</Link>
              </h2>
              <p>
                {face.teacher}
                {face.school && `, ${face.school}`}
              </p>
            </div>
            <Link className="btn btn--ghost btn--sm" href={`/classes/${face.id}`}>
              About this class
            </Link>
          </div>
          {tests.length === 0 ? <p className="cls-quiet">No tests yet. When {face.teacher} sets one, it appears here and on your home page.</p> : <TestRows tests={tests.slice(0, SHOWN)} now={now} />}
          {tests.length > SHOWN && (
            <Link className="cls-more" href={`/classes/${face.id}`}>
              All {tests.length} tests
            </Link>
          )}
        </section>
      ))}

      {classes.length > 0 && (
        <details className="cls-another">
          <summary>Join another class</summary>
          <CodeForm />
        </details>
      )}
      {schoolsAvailable() && (
        <p className="cls-quiet">
          Got a slip from your school? <Link href="/my-school/join">Enter its code</Link>
        </p>
      )}
    </section>
  );
}
