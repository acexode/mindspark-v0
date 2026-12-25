import Link from "next/link";
import { Plus } from "@phosphor-icons/react/dist/ssr";
import { requireSchool } from "@/lib/server/schools/access";
import { classLines } from "@/lib/server/schools/overview";

export const metadata = { title: "Classes — Mindspark" };

export default async function SchoolClassesPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const pass = await requireSchool((await params).schoolId, "admin");
  const at = `/school/${pass.school.id}`;
  const classes = await classLines(pass);
  return (
    <section className="page tch sch">
      <header className="tch-head">
        <div>
          <h1>Classes</h1>
          <p>Open one to choose who teaches it.</p>
        </div>
        {classes.length > 0 && (
          <Link className="btn btn--primary" href={`${at}/classes/new`}>
            <Plus size={18} weight="bold" aria-hidden /> Add classes
          </Link>
        )}
      </header>
      {classes.length === 0 ? (
        <div className="tch-empty">
          <h2>Add every class at once</h2>
          <p>Tick the levels the school has, type the arms, and all of them are made together. Teachers and students come after.</p>
          <Link className="btn btn--primary" href={`${at}/classes/new`}>
            Add classes
          </Link>
        </div>
      ) : (
        <div className="sch-tablewrap">
          <table className="sch-table sch-table--links sch-table--stack">
            <thead>
              <tr>
                <th scope="col">Class</th>
                <th scope="col">Class teacher</th>
                <th scope="col" className="sch-table__num">Students</th>
                <th scope="col">Subjects with a teacher</th>
              </tr>
            </thead>
            <tbody>
              {classes.map((c) => (
                <tr key={c.id}>
                  <th scope="row">
                    <Link href={`${at}/classes/${c.id}`}>{c.name}</Link>
                  </th>
                  <td data-label="Class teacher" data-empty={c.classTeacher ? undefined : true}>{c.classTeacher ?? "Nobody yet"}</td>
                  <td data-label="Students" className="sch-table__num">{c.students}</td>
                  <td data-label="With a teacher">
                    {c.subjects === 0 ? (
                      <span data-empty>No subjects yet</span>
                    ) : (
                      <span className="sch-cover" data-full={c.covered === c.subjects || undefined}>
                        <i aria-hidden style={{ "--part": `${Math.round((c.covered / c.subjects) * 100)}%` } as React.CSSProperties} />
                        {c.covered === c.subjects ? `All ${c.subjects}` : `${c.covered} of ${c.subjects}`}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
