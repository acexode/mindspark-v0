"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  addGoal,
  addGoalInput,
  editGoal,
  editGoalInput,
  forgetEverything,
  hideFact,
  hideFactInput,
  preferencesInput,
  removeGoal,
  removeGoalInput,
  setPreferences,
  MAX_GOALS,
} from "@/lib/domain/learning-memory/edit";
import type { StoredMemory } from "@/lib/domain/learning-memory/types";
import { localDate } from "@/lib/domain/student/activity";
import { readProfile, updateProfile } from "@/lib/server/profile/store";

export type MemoryActionResult = { ok: true } | { ok: false; error: string };

const NO_PROFILE: MemoryActionResult = { ok: false, error: "Set up your profile first." };
const UNREADABLE: MemoryActionResult = { ok: false, error: "That change could not be read. Refresh the page and try again." };

/** The first problem with an input, in the words the schema gives (goal rules are written for students). */
function problem(error: z.ZodError): MemoryActionResult {
  const issue = error.issues.find((i) => i.path.includes("text"));
  return issue ? { ok: false, error: issue.message } : UNREADABLE;
}

/**
 * Applies one change to `StudentProfile.memory`. `change` returns null when the change cannot be made (a goal that
 * no longer exists, the goal limit), so the student is told rather than silently ignored.
 */
async function change(apply: (memory: StoredMemory | undefined) => StoredMemory | null, refusal: string): Promise<MemoryActionResult> {
  if (!(await readProfile())) return NO_PROFILE;
  let refused = false;
  await updateProfile((profile) => {
    const next = apply(profile.memory);
    if (!next) {
      refused = true;
      return profile;
    }
    return { ...profile, memory: next };
  });
  if (refused) return { ok: false, error: refusal };
  revalidatePath("/profile/memory");
  revalidatePath("/home");
  return { ok: true };
}

const newGoalId = () => `g${randomUUID().replace(/-/g, "").slice(0, 10)}`;

// Server actions are public endpoints: every input arrives as `unknown` and is parsed before anything is read.

export async function addMemoryGoal(input: unknown): Promise<MemoryActionResult> {
  const parsed = addGoalInput.safeParse(input);
  if (!parsed.success) return problem(parsed.error);
  const goal = { id: newGoalId(), text: parsed.data.text, setOn: localDate() };
  return change((memory) => addGoal(memory, goal), `You can keep up to ${MAX_GOALS} goals. Remove one to add another.`);
}

export async function editMemoryGoal(input: unknown): Promise<MemoryActionResult> {
  const parsed = editGoalInput.safeParse(input);
  if (!parsed.success) return problem(parsed.error);
  const { id, text } = parsed.data;
  return change((memory) => editGoal(memory, id, text, localDate(), newGoalId()), "That goal has already been removed.");
}

export async function removeMemoryGoal(input: unknown): Promise<MemoryActionResult> {
  const parsed = removeGoalInput.safeParse(input);
  if (!parsed.success) return UNREADABLE;
  return change((memory) => removeGoal(memory, parsed.data.id), "");
}

export async function saveMemoryPreferences(input: unknown): Promise<MemoryActionResult> {
  const parsed = preferencesInput.safeParse(input);
  if (!parsed.success) return UNREADABLE;
  return change((memory) => setPreferences(memory, parsed.data), "");
}

export async function removeMemoryFact(input: unknown): Promise<MemoryActionResult> {
  const parsed = hideFactInput.safeParse(input);
  if (!parsed.success) return UNREADABLE;
  return change((memory) => hideFact(memory, parsed.data.key), "");
}

const forgetInput = z.object({ confirm: z.literal("forget") });

/** Needs the explicit confirmation word, so no stray call can wipe a student's memory. */
export async function forgetEverythingAction(input: unknown): Promise<MemoryActionResult> {
  if (!forgetInput.safeParse(input).success) return UNREADABLE;
  const now = new Date().toISOString();
  return change(() => forgetEverything(now), "");
}
