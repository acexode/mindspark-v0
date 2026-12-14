"use server";

import { revalidatePath } from "next/cache";
import { normaliseSchool } from "@/lib/domain/report/branding";
import { readProfile, updateProfile } from "@/lib/server/profile/store";

/** Saves the school name and logo for the report. An empty name clears both. Re-validated here, never trusted from the form. */
export async function saveSchool(input: { name?: unknown; logo?: unknown }): Promise<{ ok: boolean }> {
  if (!(await readProfile())) return { ok: false };
  const school = normaliseSchool(input);
  await updateProfile((current) => {
    const next = { ...current, school: school ?? undefined };
    if (!school) delete next.school;
    return next;
  });
  revalidatePath("/report");
  return { ok: true };
}
