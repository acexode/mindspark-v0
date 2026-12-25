"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { registerAccess } from "@/lib/server/school-days/access";
import { saveRegister } from "@/lib/server/school-days/register";
import type { Outcome } from "@/lib/server/schools/outcome";

const id = z.string().min(1).max(80);
const MOST = 400;
const inputSchema = z.object({
  day: z.string().max(10),
  marks: z.record(id, z.enum(["here", "late", "absent"])).refine((m) => Object.keys(m).length <= MOST),
  seen: z.string().max(40).nullable(),
  weekend: z.boolean(),
});

export async function takeRegister(schoolId: string, classId: string, raw: unknown): Promise<Outcome> {
  const ids = z.tuple([id, id]).safeParse([schoolId, classId]);
  if (!ids.success) return { ok: false, message: "That page can't be found." };
  const access = await registerAccess(...ids.data);
  if (!access.ok) return access;
  const input = inputSchema.safeParse(raw);
  if (!input.success) return { ok: false, message: "Something in that wasn't right. Open the page again and try once more." };
  const saved = await saveRegister(access, input.data);
  if (saved.ok) {
    revalidatePath("/teach", "layout");
    revalidatePath("/school", "layout");
  }
  return saved;
}
