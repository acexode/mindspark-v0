import Link from "next/link";
import { Directory } from "@/features/school-lists/components/directory";
import { requireList } from "@/lib/server/school-lists/access";
import { choicesOf, listOf } from "@/lib/server/school-lists/list";

export const metadata = { title: "Students — Mindspark" };

export default async function StudentsPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const pass = await requireList((await params).schoolId);
  const students = await listOf(pass);
  const at = `/school/${pass.school.id}`;
  const here = students.filter((s) => !s.leftAt);
  const without = here.filter((s) => s.state === "none").length;
  const inside = here.filter((s) => s.state !== "none" && s.state !== "waiting").length;

  if (pass.classes.length === 0) {
    return (
      <section className="page tch">
        <header className="tch-head">
          <h1>Students</h1>
        </header>
        <div className="tch-empty">
          <h2>Add your classes first</h2>
          <p>Every student goes in a class, so Mindspark needs to know which classes you have. Then you can paste your lists.</p>
          <Link className="btn btn--primary" href={`${at}/classes`}>
            Add classes
          </Link>
        </div>
      </section>
    );
  }
  if (students.length === 0) {
    return (
      <section className="page tch">
        <header className="tch-head">
          <h1>Students</h1>
        </header>
        <div className="tch-empty">
          <h2>Bring in your class lists</h2>
          <p>Copy them from your spreadsheet, or choose a file. You check everything before anyone is added.</p>
          <ol className="tch-steps">
            <li>Paste the names and classes. A list of the whole school is fine.</li>
            <li>Make their log-ins and print a slip for each student.</li>
            <li>Hand the slips out. Each student chooses their own password.</li>
          </ol>
          <Link className="btn btn--primary" href={`${at}/students/add`}>
            Add students
          </Link>
        </div>
      </section>
    );
  }
  return (
    <section className="page tch">
      <header className="tch-head">
        <div>
          <h1>Students</h1>
          <p>
            {here.length} on your lists. {inside} {inside === 1 ? "has" : "have"} logged in, and {here.filter((s) => s.agreed).length} share their learning with staff.
          </p>
        </div>
        <div className="sl-actions">
          <Link className={without > 0 ? "btn btn--secondary" : "btn btn--primary"} href={`${at}/students/add`}>
            Add students
          </Link>
          {without > 0 && (
            <Link className="btn btn--primary" href={`${at}/students/slips`}>
              Make {without} log-in{without === 1 ? "" : "s"}
            </Link>
          )}
        </div>
      </header>
      <nav className="sl-ways" aria-label="More with your lists">
        {without === 0 && <Link href={`${at}/students/slips`}>Print lost slips again</Link>}
        <Link href={`${at}/students/learning`}>How each class is doing</Link>
        <Link href={`${at}/students/move-up`}>Move everyone up at the end of the year</Link>
      </nav>
      <Directory students={students} classes={choicesOf(pass)} base={`${at}/students`} />
    </section>
  );
}
