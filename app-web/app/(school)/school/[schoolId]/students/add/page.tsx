import { redirect } from "next/navigation";
import { AddList } from "@/features/school-lists/components/add-list";
import { BackLink } from "@/features/school-lists/components/back-link";
import { requireList } from "@/lib/server/school-lists/access";
import { choicesOf } from "@/lib/server/school-lists/list";

export const metadata = { title: "Add students — Mindspark" };

export default async function AddStudentsPage({ params }: { params: Promise<{ schoolId: string }> }) {
  const pass = await requireList((await params).schoolId);
  const at = `/school/${pass.school.id}/students`;
  if (pass.classes.length === 0) redirect(at);
  const already = (await pass.repo.students({ left: true })).map((s) => ({ name: s.name, classId: s.classId, admissionNo: s.admissionNo }));
  return (
    <section className="page tch">
      <BackLink href={at}>Students</BackLink>
      <header className="tch-head">
        <h1>Add students</h1>
      </header>
      <AddList schoolId={pass.school.id} classes={choicesOf(pass)} already={already} />
    </section>
  );
}
