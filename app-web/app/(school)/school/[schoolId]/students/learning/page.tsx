import Link from "next/link";
import { BackLink } from "@/features/school-lists/components/back-link";
import { ReadinessTotals } from "@/features/school-lists/components/class-parts";
import { HOW_COUNTED, Sharing, SpreadKey, SubjectList } from "@/features/school-lists/components/figures";
import { requireList } from "@/lib/server/school-lists/access";
import { classTotals } from "@/lib/server/school-lists/learning";
import { choicesOf } from "@/lib/server/school-lists/list";

export const metadata = { title: "How each class is doing — Mindspark" };

/** Totals for one class at a time. An administrator never sees one student's learning here. */
export default async function LearningPage({ params, searchParams }: { params: Promise<{ schoolId: string }>; searchParams: Promise<{ class?: string }> }) {
  const pass = await requireList((await params).schoolId);
  const wanted = (await searchParams).class;
  const listed = new Set((await pass.repo.students()).map((s) => s.classId));
  const klass = pass.classes.find((c) => c.id === wanted) ?? pass.classes.find((c) => listed.has(c.id)) ?? pass.classes[0];
  const totals = klass ? await classTotals(pass, klass) : null;
  const at = `/school/${pass.school.id}/students`;
  return (
    <section className="page tch">
      <BackLink href={at}>Students</BackLink>
      <header className="tch-head">
        <div>
          <h1>How each class is doing</h1>
          <p>Totals for a class, never one student&apos;s own marks. Those are between them and their teachers.</p>
        </div>
      </header>
      {!klass || !totals ? (
        <p className="sl-none">Add your classes first, then look here.</p>
      ) : (
        <>
          <nav className="sl-pickclass" aria-label="Class">
            {choicesOf(pass).map((c) => (
              <Link key={c.id} href={`${at}/learning?class=${c.id}`} aria-current={c.id === klass.id ? "page" : undefined} scroll={false}>
                {c.name}
              </Link>
            ))}
          </nav>
          {totals.onList === 0 && <p className="sl-sharing">Nobody is on this class&apos;s list yet.</p>}
          <Sharing sharing={totals.sharing} onList={totals.onList} />
          <section className="tch-section" aria-labelledby="by-subject">
            <div className="tch-section__head">
              <h2 id="by-subject">{totals.className} by subject</h2>
              <SpreadKey />
            </div>
            {totals.subjects.length === 0 ? <p className="sl-none">No subjects are set for this class yet.</p> : <SubjectList subjects={totals.subjects} />}
            <p className="sl-quiet">{HOW_COUNTED}</p>
          </section>
          {totals.readiness && (
            <section className="tch-section" aria-labelledby="by-exam">
              <h2 id="by-exam">Final exams</h2>
              <ReadinessTotals readiness={totals.readiness} />
            </section>
          )}
        </>
      )}
    </section>
  );
}
