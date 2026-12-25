import "server-only";
import { notFound, redirect } from "next/navigation";
import type { IgcsePaper } from "@/lib/content/igcse-schema";
import type { StudentProfile } from "@/lib/domain/student/types";
import { igcseAccess } from "./access";
import { igcseCourse, paperOf, type IgcseCourse } from "./bank";
import { getIgcsePaper, type IgcsePaperSession } from "./paper-store";

/** What every page about one paper starts with: the student's own session, with its course and paper. */
export async function openPaper(id: string): Promise<{ session: IgcsePaperSession; course: IgcseCourse; paper: IgcsePaper; profile: StudentProfile }> {
  const access = await igcseAccess();
  if (!access.ok) redirect("/igcse");
  const session = await getIgcsePaper(access.profileId, id);
  const course = session && igcseCourse(session.subjectId);
  const paper = course && paperOf(course, session.paperId);
  if (!session || !course || !paper) notFound();
  return { session, course, paper, profile: access.profile };
}
