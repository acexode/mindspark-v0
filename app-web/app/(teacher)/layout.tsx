import { TeacherShell } from "@/components/layout/teacher-shell";
import { requireTeacher } from "@/lib/server/classes/require-teacher";
import { classRepo } from "@/lib/server/classes/store";

export const dynamic = "force-dynamic";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const teacher = await requireTeacher();
  const classes = await classRepo().classesOf(teacher.id);
  return (
    <TeacherShell name={teacher.name} school={teacher.school} classes={classes.map(({ id, name }) => ({ id, name }))}>
      {children}
    </TeacherShell>
  );
}
