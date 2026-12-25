import { MarksPage } from "@/features/school-results/components/marks/marks-page";
import { requireSheet } from "@/lib/server/school-results/access";
import { requireSchool } from "@/lib/server/schools/access";

export const metadata = { title: "Marks — Mindspark" };

/** One subject's marks, for an administrator standing in for its teacher. */
export default async function AdminMarksPage({ params }: { params: Promise<{ schoolId: string; sheetId: string; subjectKey: string }> }) {
  const { schoolId, sheetId, subjectKey: raw } = await params;
  await requireSchool(schoolId, "admin");
  const subjectKey = decodeURIComponent(raw);
  const pass = await requireSheet(sheetId, "marks", { subjectKey, schoolId });
  return <MarksPage pass={pass} subjectKey={subjectKey} back={{ href: `/school/${schoolId}/results/${sheetId}`, words: pass.className }} className="page tch sch" />;
}
