"use server";

import { revalidatePath } from "next/cache";
import { normalisePreferences } from "@/lib/domain/student/accessibility";
import type { AccessibilityPreferences } from "@/lib/domain/student/types";
import { readProfile, updateProfile } from "@/lib/server/profile/store";

/** Saves the reading and motion settings. The input is re-validated here; the client is never trusted with the shape. */
export async function saveAccessibility(input: Partial<AccessibilityPreferences>): Promise<{ ok: boolean }> {
  if (!(await readProfile())) return { ok: false };
  const accessibilityPreferences = normalisePreferences(input);
  await updateProfile((current) => ({ ...current, accessibilityPreferences }));
  // The settings apply to <html>, so every page needs to re-render.
  revalidatePath("/", "layout");
  return { ok: true };
}
