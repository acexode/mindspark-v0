import { BackLink } from "@/features/school-lists/components/back-link";
import { MoveUp } from "@/features/school-lists/components/move-up";
import { requireList } from "@/lib/server/school-lists/access";
import { moveUpSheet } from "@/lib/server/school-lists/moves";

export const metadata = { title: "Move everyone up — Mindspark" };

export default async function MoveUpPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const pass = await requireList((await params).schoolId);
  const sheet = await moveUpSheet(pass);
  return (
    <section className="page tch">
      <BackLink href={`/school/${pass.school.id}/students`}>Students</BackLink>
      <header className="tch-head">
        <div>
          <h1>Move everyone up</h1>
          <p>For the end of a school year. Mark who repeats and who leaves; everyone else goes with their class. Nothing changes until you&apos;ve checked it.</p>
        </div>
      </header>
      {sheet.classes.some((c) => c.students.length > 0) ? <MoveUp schoolId={pass.school.id} sheet={sheet} /> : <p className="sl-none">There is nobody on your lists to move yet.</p>}
    </section>
  );
}
