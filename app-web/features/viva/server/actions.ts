"use server";

import { revalidatePath } from "next/cache";
import { MAX_ANSWER_CHARS } from "@/lib/domain/viva/flow";
import { vivaAccess } from "@/lib/server/viva/access";
import { answerVivaTurn, beginVivaSession, endVivaEarly, reportVivaSession, type StepOutcome } from "@/lib/server/viva/service";
import { deleteVivaSession } from "@/lib/server/viva/store";

/**
 * The browser asks; the server decides. Each action checks who the student is, and the session's own state decides
 * what happens: an answer can only go to the question being asked now, and the clock is the server's.
 */
const ID = /^v-[A-Za-z0-9-]{1,40}$/;
const TURN = /^t\d{1,3}$/;

async function forStudent(id: string, run: (profileId: string) => Promise<StepOutcome>): Promise<StepOutcome> {
  const access = await vivaAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!ID.test(id)) return { ok: false, message: "That session is no longer here." };
  return run(access.profileId);
}

export async function beginViva(id: string): Promise<StepOutcome> {
  return forStudent(id, (profileId) => beginVivaSession(profileId, id));
}

export async function answerViva(id: string, turnId: string, answer: string): Promise<StepOutcome> {
  if (!TURN.test(turnId)) return { ok: false, message: "That question is no longer open." };
  const text = typeof answer === "string" ? answer.trim() : "";
  if (!text) return { ok: false, message: "Type your answer first, or pass on this one." };
  if (text.length > MAX_ANSWER_CHARS) return { ok: false, message: "That answer is too long. Keep it to the main points." };
  return forStudent(id, (profileId) => answerVivaTurn(profileId, id, turnId, { kind: "answer", text }));
}

export async function passViva(id: string, turnId: string): Promise<StepOutcome> {
  if (!TURN.test(turnId)) return { ok: false, message: "That question is no longer open." };
  return forStudent(id, (profileId) => answerVivaTurn(profileId, id, turnId, { kind: "pass" }));
}

export async function endViva(id: string): Promise<StepOutcome> {
  return forStudent(id, (profileId) => endVivaEarly(profileId, id));
}

export async function reportViva(id: string): Promise<StepOutcome> {
  const outcome = await forStudent(id, (profileId) => reportVivaSession(profileId, id));
  if (outcome.ok) revalidatePath("/viva");
  return outcome;
}

export async function deleteViva(id: string): Promise<void> {
  const access = await vivaAccess();
  if (!access.ok || !ID.test(id)) return;
  await deleteVivaSession(access.profileId, id);
  revalidatePath("/viva");
}
