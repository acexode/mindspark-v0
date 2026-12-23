import Link from "next/link";
import { notFound } from "next/navigation";
import { CaretLeft } from "@phosphor-icons/react/dist/ssr";
import { NewTestForm, type PickSubject } from "@/features/classes/components/teacher/new-test-form";
import { classSubjects } from "@/lib/server/classes/bank";
import { requireTeacher } from "@/lib/server/classes/require-teacher";
import { classFor } from "@/lib/server/classes/teacher";

export const metadata = { title: "New test — Mindspark" };

export default async function NewTestPage({ params }: { params: Promise<{ classId: string }> }) {
  const teacher = await requireTeacher();
  const room = await classFor(teacher.id, (await params).classId);
  if (!room) notFound();
  const subjects = classSubjects(room).map(({ subject, pool }): PickSubject => {
    const counts = new Map<string, number>();
    for (const q of pool) counts.set(q.subtopicId, (counts.get(q.subtopicId) ?? 0) + 1);
    return {
      id: subject.id,
      name: subject.name,
      topics: subject.topics
        .map((t) => ({ id: t.id, name: t.name, subtopics: t.subtopics.flatMap((s) => (counts.has(s.id) ? [{ id: s.id, name: s.name, count: counts.get(s.id)! }] : [])) }))
        .filter((t) => t.subtopics.length > 0),
    };
  });

  return (
    <section className="page tch">
      <Link href={`/teach/classes/${room.id}`} className="tch-back">
        <CaretLeft size={14} weight="bold" aria-hidden /> {room.name}
      </Link>
      <header className="tch-head">
        <div>
          <h1>New test</h1>
          <p>Reviewed multiple choice questions, one mark each, nothing taken off for a wrong answer. It marks itself.</p>
        </div>
      </header>
      {subjects.length > 0 ? <NewTestForm classId={room.id} subjects={subjects} /> : <p className="tch-empty">This class&apos;s subjects have no reviewed questions at the moment.</p>}
    </section>
  );
}
