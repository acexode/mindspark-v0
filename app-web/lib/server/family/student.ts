import "server-only";
import { and, eq, gt, isNull } from "drizzle-orm";
import { hasRoom, mayRemoveParent, readShares } from "@/lib/domain/family/sight";
import { firstNameOf } from "@/lib/domain/family/words";
import { isAdultRole } from "@/lib/domain/auth/validation";
import { signInAttemptKey } from "@/lib/domain/auth/rate-limit";
import { NO_SHARES, type Guardian, type Shares } from "@/lib/domain/schools/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { adultRecord } from "@/lib/server/adults/access";
import { guardianLink, guardiansOf, setShares, unlinkGuardian } from "@/lib/server/adults/guardians";
import { accountForProfile } from "@/lib/server/auth";
import { allowSignInAttempt } from "@/lib/server/auth/attempt-store";
import type { AccountSummary } from "@/lib/server/auth/types";
import { getDb, inTransaction } from "@/lib/server/db/client";
import { inviteCodes } from "@/lib/server/db/schema";
import { readProfileById } from "@/lib/server/profile/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { createInvite } from "@/lib/server/schools/invites";
import { record } from "@/lib/server/schools/log";

/** A student's side of being linked to a parent: codes, who is linked, what they share. Always the signed-in student's own. */
export type Said = { ok: true } | { ok: false; message: string };
export type StudentPass = { ok: true; account: AccountSummary; profile: StudentProfile } | { ok: false; message: string };

const no = (message: string) => ({ ok: false, message }) as const;

/** Whether this account (from `currentAccount`) may use the page about parents. */
export async function familyStudent(account: AccountSummary | null): Promise<StudentPass> {
  if (!schoolsAvailable()) return no("That page can't be found.");
  if (!account) return no("Make an account or log in first.");
  if (isAdultRole(account.role)) return no("This page is for students.");
  if (account.temporaryPassword) return no("Choose your own password first.");
  const profile = await readProfileById(account.profileId);
  return profile?.onboarded ? { ok: true, account, profile } : no("Finish setting up your account first.");
}

export interface LinkedParent {
  id: string;
  name: string;
  via: Guardian["via"];
  linkedAt: string;
  shares: Shares;
}

export async function parentsOf(childId: string): Promise<LinkedParent[]> {
  return Promise.all(
    (await guardiansOf(childId)).map(async (link) => {
      const account = await accountForProfile(link.adultId);
      return { id: link.adultId, name: account ? (await adultRecord(account)).name : "A parent", via: link.via, linkedAt: link.linkedAt, shares: link.shares ?? NO_SHARES };
    }),
  );
}

const waiting = (childId: string, now: number) => and(eq(inviteCodes.childId, childId), eq(inviteCodes.kind, "guardian"), isNull(inviteCodes.usedAt), gt(inviteCodes.expiresAt, new Date(now).toISOString()));

/** Codes still good, without the codes themselves: those can't be read again. */
export async function waitingCodes(childId: string, now = Date.now()): Promise<Array<{ id: string; expiresAt: string; fromSchool: boolean }>> {
  const rows = await (await getDb()).select({ id: inviteCodes.id, expiresAt: inviteCodes.expiresAt, schoolId: inviteCodes.schoolId }).from(inviteCodes).where(waiting(childId, now));
  return rows.map((r) => ({ id: r.id, expiresAt: new Date(r.expiresAt).toISOString(), fromSchool: r.schoolId !== null }));
}

const own = (childId: string) => and(eq(inviteCodes.childId, childId), eq(inviteCodes.kind, "guardian"), isNull(inviteCodes.schoolId), isNull(inviteCodes.usedAt));

/** A new code. Any earlier one the student made stops working, so there is never more than one about. */
export async function makeCode(childId: string, profile: StudentProfile): Promise<{ ok: true; code: string; expiresAt: string } | { ok: false; message: string }> {
  if (!(await allowSignInAttempt(signInAttemptKey("family-code", childId)))) return no("That's a lot of codes. Wait a minute, then try again.");
  if (!hasRoom((await guardiansOf(childId)).length)) return no("Four adults are linked to you already, which is the most there can be.");
  const made = await inTransaction(async () => {
    await cancelCodes(childId);
    return createInvite({ grant: { kind: "guardian", childName: firstNameOf(profile.preferredName) }, createdBy: childId, childId });
  });
  return { ok: true, code: made.code, expiresAt: made.expiresAt };
}

export async function cancelCodes(childId: string): Promise<void> {
  await (await getDb()).delete(inviteCodes).where(own(childId));
}

export async function removeParent(pass: Extract<StudentPass, { ok: true }>, adultId: string): Promise<Said> {
  if (!mayRemoveParent(pass.profile.educationLevel)) return no("While you're at school you can't remove a parent on your own. Ask them, your school or us.");
  const childId = pass.account.profileId;
  const removed = await inTransaction(async () => {
    const parent = (await parentsOf(childId)).find((p) => p.id === adultId);
    if (!parent || !(await unlinkGuardian(adultId, childId))) return false;
    await record({ action: "guardian-removed", said: `You removed ${parent.name}. They no longer see anything of yours.`, actor: { id: childId, name: firstNameOf(pass.profile.preferredName) }, aboutId: childId });
    return true;
  });
  return removed ? { ok: true } : no("That person isn't linked to you any more.");
}

export async function shareWith(pass: Extract<StudentPass, { ok: true }>, adultId: string, raw: unknown): Promise<Said> {
  if (pass.profile.educationLevel !== "undergraduate") return no("This choice is for university students.");
  const childId = pass.account.profileId;
  if (!(await guardianLink(adultId, childId)) || !(await setShares(adultId, childId, readShares(raw)))) return no("That person isn't linked to you any more.");
  return { ok: true };
}
