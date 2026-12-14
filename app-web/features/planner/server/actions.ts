"use server";

import { revalidatePath } from "next/cache";
import { applyMark, normaliseSettings, type SettingsInput } from "@/lib/domain/planner/settings";
import type { MarkStatus } from "@/lib/domain/planner/types";
import { readProfile, updateProfile } from "@/lib/server/profile/store";
import { plannerToday, weekPlanFor } from "@/lib/server/planner/service";

export type PlannerResult = { ok: true } | { ok: false; message: string };

function refresh() {
  revalidatePath("/planner");
  revalidatePath("/home");
}

export async function savePlannerSettings(input: SettingsInput): Promise<PlannerResult> {
  const profile = await readProfile();
  if (!profile?.onboarded) return { ok: false, message: "Finish setting up your profile first." };
  const today = plannerToday();
  const result = normaliseSettings(input, profile.selectedSubjectIds, today, new Date().toISOString(), profile.planner?.settings.startedOn ?? today);
  if (!result.ok) return result;
  await updateProfile((current) => ({
    ...current,
    planner: { settings: result.settings, marks: current.planner?.marks ?? {} },
  }));
  refresh();
  return { ok: true };
}

/**
 * Marks a session done or skipped, or clears the mark (`status: null`). The slot is looked up in
 * the plan the server derives now, so the client only names it and never supplies what it was.
 */
export async function markPlanSlot(input: { date: string; key: string; status: MarkStatus | null }): Promise<PlannerResult> {
  const profile = await readProfile();
  if (!profile?.planner) return { ok: false, message: "Set up your planner first." };
  if (input.status !== null && input.status !== "done" && input.status !== "skipped") return { ok: false, message: "Unknown status." };
  const today = plannerToday();
  if (input.date > today) return { ok: false, message: "You can mark today's sessions, not future ones." };

  const day = weekPlanFor(profile, today)?.days.find((d) => d.date === input.date);
  const slot = day?.slots.find((s) => s.key === input.key);
  if (!slot) return { ok: false, message: "That session is no longer in your plan. Refresh to see the new one." };

  const mark = { key: slot.key, subjectId: slot.subjectId, subtopicId: slot.subtopicId, kind: slot.kind, title: slot.title };
  await updateProfile((current) =>
    current.planner
      ? { ...current, planner: applyMark(current.planner, mark, input.status, input.date, today, new Date().toISOString()) }
      : current,
  );
  refresh();
  return { ok: true };
}

/** Turns the planner off. Nothing else on the profile changes. */
export async function clearPlanner(): Promise<PlannerResult> {
  await updateProfile((current) => ({ ...current, planner: undefined }));
  refresh();
  return { ok: true };
}
