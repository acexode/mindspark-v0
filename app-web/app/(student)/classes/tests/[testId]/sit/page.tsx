import { redirect } from "next/navigation";
import { ClassExam } from "@/features/classes/components/student/class-exam";
import { classStudentAccess } from "@/lib/server/classes/access";
import { runningPaper } from "@/lib/server/classes/sitting";

export const metadata = { title: "Class test — Mindspark" };

/** The test itself. Anyone without a running attempt is sent to its front page, which says why. */
export default async function SitTestPage({ params }: { params: Promise<{ testId: string }> }) {
  const { testId } = await params;
  const access = await classStudentAccess();
  const paper = access.ok ? await runningPaper(access.profileId, testId) : null;
  if (!access.ok || !paper) redirect(`/classes/tests/${testId}`);
  return <ClassExam testId={testId} paper={paper} name={access.profile.preferredName} />;
}
