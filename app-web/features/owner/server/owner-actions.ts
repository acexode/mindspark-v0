"use server";

import { revalidatePath } from "next/cache";
import { ownerAccess } from "@/lib/server/adults/access";
import { answerSchool } from "@/lib/server/schools/owner";

/** After the phone call. */
export async function decide(schoolId: string, answer: "approved" | "refused"): Promise<{ ok: true } | { ok: false; message: string }> {
  const access = await ownerAccess();
  if (!access.ok) return { ok: false, message: "That page can't be found." };
  if (typeof schoolId !== "string" || (answer !== "approved" && answer !== "refused")) return { ok: false, message: "That school can't be found." };
  const done = await answerSchool(access.adult, schoolId, answer);
  if (done.ok) revalidatePath("/owner");
  return done;
}
