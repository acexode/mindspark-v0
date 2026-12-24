import { TeacherShell } from "@/components/layout/teacher-shell";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";
import { requireTeacher } from "@/lib/server/classes/require-teacher";
import { ownClasses } from "@/lib/server/school-lists/access";
import { classRepo } from "@/lib/server/classes/store";

export const dynamic = "force-dynamic";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const teacher = await requireTeacher();
  const { account } = await requireAdult();
  const [classes, areas, own] = await Promise.all([classRepo().classesOf(teacher.id), areasOf(account), ownClasses(teacher.id)]);
  return (
    <TeacherShell name={teacher.name} school={teacher.school} areas={areas} classes={classes.map(({ id, name }) => ({ id, name }))} own={own.map(({ id, name }) => ({ id, name }))}>
      {children}
    </TeacherShell>
  );
}
