import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";
import { ClassTeacher, DeleteClass, RenameClass, SubjectTeachers } from "@/features/schools/components/class-editor";
import { getCountry } from "@/lib/content/countries";
import { plural } from "@/lib/domain/classes/labels";
import { requireSchool } from "@/lib/server/schools/access";
import { testsOfClass } from "@/lib/server/schools/classes";
import { testsIn } from "@/lib/server/schools/kept-rooms";
import { offeredSubjects } from "@/lib/server/schools/offered";
import { classNameIn } from "@/lib/server/schools/view";

export const metadata = { title: "Class — Mindspark" };

export default async function SchoolClassPage({ params }: { params: Promise<{ schoolId: string; classId: string }> }) {
  const { schoolId, classId } = await params;
  const pass = await requireSchool(schoolId, "admin");
  const { school, repo } = pass;
  const klass = await repo.classById(classId);
  if (!klass) notFound();
  const [teaching, staff, students, allTests] = await Promise.all([repo.teaching({ classId }), repo.staff(), repo.students({ classId }), testsOfClass(pass, classId)]);
  const tests = await testsIn(teaching);
  const country = getCountry(school.country);
  const ours = new Map(offeredSubjects(country).map((o) => [o.subjectId, o.levels]));
  const name = classNameIn(school, klass);
  const at = `/school/${school.id}`;
  const people = staff.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  const taught = school.subjects.flatMap((s) => {
    const row = teaching.find((t) => t.subjectKey === s.key);
    return row ? [{ key: s.key, name: s.name, lessons: Boolean(s.subjectId && ours.get(s.subjectId)?.includes(klass.level)), staffId: row.staffId, tests: tests.get(row.id) ?? 0 }] : [];
  });
  const others = school.subjects.filter((s) => !taught.some((t) => t.key === s.key)).map(({ key, name }) => ({ key, name }));
  const them = { schoolId: school.id, classId, name };

  return (
    <section className="page tch sch">
      <Link href={`${at}/classes`} className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> Classes
      </Link>
      <header className="tch-head">
        <div>
          <h1>{name}</h1>
        </div>
      </header>

      <div className="sch-two">
        <section className="tch-section" aria-labelledby="teachers-title">
          <div>
            <h2 id="teachers-title">Subjects and teachers</h2>
            {people.length === 1 && <p className="sch-hint">{school.status === "waiting" ? "Only you can be chosen until we've called and you can invite staff." : "Only you work here so far."} {school.status !== "waiting" && <Link href={`${at}/staff/invite`}>Invite a teacher</Link>}</p>}
          </div>
          {taught.length === 0 && (
            <p className="sch-none">
              {school.subjects.length === 0 ? (
                <>
                  Choose <Link href={`${at}/settings?tab=subjects`}>the school&apos;s subjects</Link> first. Then pick who teaches each one here.
                </>
              ) : (
                "This class takes no subjects yet. Add one below."
              )}
            </p>
          )}
          {(taught.length > 0 || others.length > 0) && <SubjectTeachers {...them} people={people} subjects={taught} others={others} />}
        </section>

        <aside className="sch-side">
          <section aria-labelledby="own-title">
            <h2 id="own-title">Class teacher</h2>
            <p>Helps students who can&apos;t log in, and sees how the class is doing in every subject.</p>
            <ClassTeacher {...them} people={people} now={klass.classTeacherId} />
          </section>
          <section aria-labelledby="students-title">
            <h2 id="students-title">Students</h2>
            {school.status === "waiting" ? (
              <p>You can add them after we&apos;ve called the school.</p>
            ) : (
              <Link className="sch-side__link" href={`${at}/students?class=${classId}`}>
                {students.length === 0 ? "Add students" : plural(students.length, "student")} <CaretRight size={14} weight="bold" aria-hidden />
              </Link>
            )}
          </section>
          <section aria-labelledby="name-title">
            <h2 id="name-title">Name</h2>
            <RenameClass key={klass.arm} schoolId={school.id} classId={classId} level={country.classes.find((c) => c.id === klass.level)?.name ?? klass.level} arm={klass.arm} />
          </section>
          <section aria-labelledby="delete-title">
            <h2 id="delete-title">Delete</h2>
            {students.length > 0 ? <p>A class with students in it can&apos;t be deleted. Move them to another class first.</p> : <DeleteClass {...them} tests={allTests} />}
          </section>
        </aside>
      </div>
    </section>
  );
}
