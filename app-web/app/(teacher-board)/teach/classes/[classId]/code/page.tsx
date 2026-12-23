import { notFound } from "next/navigation";
import { CodeScreen } from "@/features/classes/components/teacher/code-screen";
import { requireTeacher } from "@/lib/server/classes/require-teacher";
import { classRepo } from "@/lib/server/classes/store";
import { classFor } from "@/lib/server/classes/teacher";

export const metadata = { title: "Class code — Mindspark" };
export const dynamic = "force-dynamic";

/** Outside the teacher's shell on purpose: this one is for the whole room to look at. */
export default async function ClassCodePage({ params }: { params: Promise<{ classId: string }> }) {
  const teacher = await requireTeacher();
  const room = await classFor(teacher.id, (await params).classId);
  if (!room) notFound();
  return (
    <div data-level="teacher">
      <CodeScreen classId={room.id} className={room.name} teacher={teacher.name} code={room.code} joining={room.joining} initialCount={(await classRepo().membersOf([room.id])).length} />
    </div>
  );
}
