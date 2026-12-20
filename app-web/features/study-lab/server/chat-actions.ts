"use server";

import { revalidatePath } from "next/cache";
import { studyLabAccess } from "@/lib/server/materials/access";
import { clearChat } from "@/lib/server/materials/store";

/** Starts the conversation about a material afresh. */
export async function clearChatAction(materialId: string): Promise<void> {
  const access = await studyLabAccess();
  if (!access.ok) return;
  await clearChat(access.profileId, materialId);
  revalidatePath(`/study-lab/${materialId}`);
}
