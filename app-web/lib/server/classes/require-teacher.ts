import "server-only";
import { redirect } from "next/navigation";
import type { Teacher } from "@/lib/domain/classes/types";
import { sendAway } from "@/lib/server/adults/access";
import { teacherAccess } from "./access";

/**
 * The first line of every teacher page (a layout alone does not guard the pages under it). A student goes to their own
 * home, a visitor to log in, and a teacher who has not agreed to this version of the privacy notice is asked once.
 */
export async function requireTeacher(): Promise<Teacher> {
  const access = await teacherAccess();
  if (access.ok) return access.teacher;
  return access.reason === "not-teaching" ? redirect("/start") : sendAway(access.reason);
}
