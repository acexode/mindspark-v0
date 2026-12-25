import { MarksPage } from "@/features/school-results/components/marks/marks-page";
import { maySee } from "@/lib/domain/schools/sight";
import { requireTeaching } from "@/lib/server/classes/require-teacher";
import { requireSheet } from "@/lib/server/school-results/access";

export const metadata = { title: "Marks — Mindspark" };

/** One subject's marks for one class, typed by its teacher. */
export default async function TeacherMarksPage({ params }: { params: Promise<{ sheetId: string; subjectKey: string }> }) {
  await requireTeaching();
  const { sheetId, subjectKey: raw } = await params;
  const subjectKey = decodeURIComponent(raw);
  const pass = await requireSheet(sheetId, "marks", { subjectKey });
  // Their own subject goes back to their list; a class teacher looking at somebody else's goes back to the class.
  const teaches = pass.viewer.teaching.some((t) => t.classId === pass.klass.id && t.subjectKey === subjectKey && t.staffId === pass.staff.id);
  const whole = !teaches && maySee(pass.viewer, "results", { classId: pass.klass.id });
  return <MarksPage pass={pass} subjectKey={subjectKey} back={whole ? { href: `/teach/results/${sheetId}`, words: pass.className } : { href: "/teach/results", words: "Results" }} className="page tch" />;
}
