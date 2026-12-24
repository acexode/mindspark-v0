"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { showInviteCode } from "@/lib/domain/schools/codes";
import { currentAccount } from "@/lib/server/auth";
import { cancelCodes, familyStudent, makeCode, removeParent, shareWith, type Said } from "@/lib/server/family/student";
import { inviteLink } from "@/lib/server/invites/address";

export type MadeCode = { ok: true; shown: string; link?: string; expiresAt: string } | { ok: false; message: string };

/** The code travels back to the student's own screen once, and is kept nowhere it can be read. */
export async function makeParentCode(): Promise<MadeCode> {
  const pass = await familyStudent(await currentAccount());
  if (!pass.ok) return pass;
  const made = await makeCode(pass.account.profileId, pass.profile);
  if (!made.ok) return made;
  return { ok: true, shown: showInviteCode(made.code), link: inviteLink(await headers(), { kind: "family", code: made.code }), expiresAt: made.expiresAt };
}

export async function cancelParentCode(): Promise<Said> {
  const pass = await familyStudent(await currentAccount());
  if (!pass.ok) return pass;
  await cancelCodes(pass.account.profileId);
  revalidatePath("/profile/parents");
  return { ok: true };
}

export async function removeParentLink(adultId: string): Promise<Said> {
  const pass = await familyStudent(await currentAccount());
  if (!pass.ok) return pass;
  const done = await removeParent(pass, String(adultId).slice(0, 100));
  revalidatePath("/profile/parents");
  return done;
}

export async function setParentShares(adultId: string, shares: unknown): Promise<Said> {
  const pass = await familyStudent(await currentAccount());
  if (!pass.ok) return pass;
  const done = await shareWith(pass, String(adultId).slice(0, 100), shares);
  revalidatePath("/profile/parents");
  return done;
}
