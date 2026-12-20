"use server";

import { revalidatePath } from "next/cache";
import { gradeMaterialAnswer, type MaterialAnswerResult } from "@/lib/domain/materials/questions";
import { studyLabAccess } from "@/lib/server/materials/access";
import { deleteMaterial, getMaterial, recordAttempt } from "@/lib/server/materials/store";

export type CheckResult = ({ ok: true } & MaterialAnswerResult) | { ok: false; message: string };

/** The only place a study-lab question is graded: the key never leaves the server before the student answers. */
export async function checkMaterialAnswer(materialId: string, questionId: string, optionIndex: number): Promise<CheckResult> {
  const access = await studyLabAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 3) return { ok: false, message: "Choose one of the answers." };

  const question = (await getMaterial(access.profileId, materialId))?.questions.find((q) => q.id === questionId);
  if (!question) return { ok: false, message: "That question is no longer there." };

  const result = gradeMaterialAnswer(question, optionIndex);
  await recordAttempt(access.profileId, materialId, questionId, result.correct);
  return { ok: true, ...result };
}

export async function deleteMaterialAction(materialId: string): Promise<void> {
  const access = await studyLabAccess();
  if (!access.ok) return;
  await deleteMaterial(access.profileId, materialId);
  revalidatePath("/study-lab");
}
