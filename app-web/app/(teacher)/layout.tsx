import { TeacherShell } from "@/components/layout/teacher-shell";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";
import { requireTeaching } from "@/lib/server/classes/require-teacher";
import { classRepo } from "@/lib/server/classes/store";

export const dynamic = "force-dynamic";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { teacher, ownClasses } = await requireTeaching();
  const { account } = await requireAdult();
  const [classes, areas] = await Promise.all([classRepo().classesOf(teacher.id), areasOf(account)]);
  return (
    <TeacherShell name={teacher.name} school={teacher.school} areas={areas} ownClasses={ownClasses} classes={classes.map(({ id, name }) => ({ id, name }))}>
      {children}
    </TeacherShell>
  );
}
