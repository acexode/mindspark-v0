"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MAX_BODY, MAX_CLASSES, MAX_TITLE } from "@/lib/domain/notices/words";
import { currentAccount } from "@/lib/server/auth";
import { openNotice } from "@/lib/server/notices/read";
import { checkNotice, sendNotice, takeBack, type Checked } from "@/lib/server/notices/send";
import { schoolAccess } from "@/lib/server/schools/access";
import type { Outcome } from "@/lib/server/schools/outcome";

const id = z.string().min(1).max(80);
/** Room to be told how far over the limit it is. */
const draftSchema = z.object({
  title: z.string().max(MAX_TITLE * 5),
  body: z.string().max(MAX_BODY * 5),
  who: z.enum(["students-and-parents", "students", "parents", "staff"]),
  whole: z.boolean(),
  classIds: z.array(id).max(MAX_CLASSES),
});
const BAD = { ok: false, message: "Something in that wasn't right. Open the page again and try once more." } as const;
const idFrom = (value: unknown) => id.safeParse(value).data ?? "";

/** The notice as they will read it, and how many it reaches. Nothing is sent. */
export async function previewNotice(schoolId: string, draft: unknown): Promise<Checked | { ok: false; message: string }> {
  const access = await schoolAccess(idFrom(schoolId), "admin-approved");
  if (!access.ok) return { ok: false, message: access.message };
  const read = draftSchema.safeParse(draft);
  return read.success ? checkNotice(access, read.data) : BAD;
}

export async function sendTheNotice(schoolId: string, draft: unknown): Promise<Outcome<{ id: string }>> {
  const access = await schoolAccess(idFrom(schoolId), "admin-approved");
  if (!access.ok) return access;
  const read = draftSchema.safeParse(draft);
  if (!read.success) return BAD;
  const sent = await sendNotice(access, read.data);
  if (sent.ok) revalidatePath(`/school/${access.school.id}`, "layout");
  return sent;
}

export async function takeNoticeBack(schoolId: string, noticeId: string): Promise<Outcome> {
  const access = await schoolAccess(idFrom(schoolId), "admin");
  if (!access.ok) return access;
  const done = await takeBack(access, idFrom(noticeId));
  if (done.ok) revalidatePath(`/school/${access.school.id}`, "layout");
  return done;
}

/** The reader opened it: a student, a parent or a member of staff, for themselves only. */
export async function markNoticeOpen(schoolId: string, noticeId: string): Promise<void> {
  const account = await currentAccount();
  if (account && !account.temporaryPassword) await openNotice(account, idFrom(schoolId), idFrom(noticeId));
}
