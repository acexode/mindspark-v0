import "server-only";
import { redirect } from "next/navigation";
import { getPrivacyNotice } from "@/lib/content/legal";
import type { Teacher } from "@/lib/domain/classes/types";
import { teacherAccess } from "./access";

/**
 * The first line of every teacher page (a layout alone does not guard the pages under it). A student goes to their own
 * home, a visitor to log in, and a teacher who has not agreed to this version of the privacy notice is asked once.
 */
export async function requireTeacher(): Promise<Teacher> {
  const access = await teacherAccess();
  if (!access.ok) redirect(access.reason === "student" ? "/home" : "/login");
  if (access.teacher.consent.noticeVersion < getPrivacyNotice().version) redirect("/privacy/agree?next=/teach");
  return access.teacher;
}
