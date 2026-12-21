"use server";

import { revalidatePath } from "next/cache";
import { readProfile, updateProfile } from "@/lib/server/profile/store";

/** Turns the confidence chips on or off. Only a real boolean is accepted; the client is never trusted with the shape. */
export async function saveAskConfidence(on: unknown): Promise<{ ok: boolean }> {
  if (typeof on !== "boolean") return { ok: false };
  if (!(await readProfile())) return { ok: false };
  await updateProfile((current) => ({ ...current, preferences: { ...current.preferences, askConfidence: on } }));
  // The setting is read by the student layout, which every question page sits under.
  revalidatePath("/", "layout");
  return { ok: true };
}
