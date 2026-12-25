import { TeacherShell } from "@/components/layout/teacher-shell";
import { requireAdult } from "@/lib/server/adults/access";
import { areasOf } from "@/lib/server/adults/landing";
import { requireTeaching } from "@/lib/server/classes/require-teacher";
import { ownClasses as classesLedBy } from "@/lib/server/school-lists/access";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { workplacesOf } from "@/lib/server/schools/repo";
import { classRepo } from "@/lib/server/classes/store";

export const dynamic = "force-dynamic";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const { teacher, ownClasses } = await requireTeaching();
  const { account } = await requireAdult();
  const [classes, areas, own, places] = await Promise.all([classRepo().classesOf(teacher.id), areasOf(account), classesLedBy(teacher.id), schoolsAvailable() ? workplacesOf(teacher.id) : []]);
  return (
    <TeacherShell name={teacher.name} school={teacher.school} areas={areas} ownClasses={ownClasses} classes={classes.map(({ id, name }) => ({ id, name }))} results={places.some((p) => p.school.status === "approved")} own={own.map(({ id, name }) => ({ id, name }))}>
      {children}
    </TeacherShell>
  );
}
