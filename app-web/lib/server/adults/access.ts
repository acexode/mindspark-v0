import "server-only";
import { notFound, redirect } from "next/navigation";
import { getPrivacyNotice } from "@/lib/content/legal";
import type { Adult } from "@/lib/domain/adults/types";
import { isAdultRole } from "@/lib/domain/auth/validation";
import type { Guardian } from "@/lib/domain/schools/types";
import type { StudentProfile } from "@/lib/domain/student/types";
import { accountForProfile, currentAccount } from "@/lib/server/auth";
import type { AccountSummary } from "@/lib/server/auth/types";
import { classRepo } from "@/lib/server/classes/store";
import { readProfileById } from "@/lib/server/profile/store";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { guardianLink } from "./guardians";

export type AdultAccess = { ok: true; adult: Adult; account: AccountSummary } | { ok: false; reason: "signed-out" | "student" | "password" | "notice"; message: string };

/** An adult's own record. Someone whose record is missing is asked to agree to the notice again, which writes it. */
export async function adultRecord(account: Pick<AccountSummary, "profileId" | "name" | "createdAt">): Promise<Adult> {
  const kept = await classRepo().getTeacher(account.profileId);
  return kept ?? { id: account.profileId, name: account.name, consent: { at: account.createdAt, noticeVersion: "" }, createdAt: account.createdAt };
}

/**
 * Who this adult is. Every other way in for adults (a school's, a class's, a parent's, the owner's) starts here, so a
 * password somebody else chose, or a notice not yet agreed to, stops all of them.
 */
export async function adultAccess(): Promise<AdultAccess> {
  const account = await currentAccount();
  if (!account) return { ok: false, reason: "signed-out", message: "Log in first." };
  if (!isAdultRole(account.role)) return { ok: false, reason: "student", message: "This page is for teachers, schools and parents." };
  if (account.temporaryPassword) return { ok: false, reason: "password", message: "Choose your own password first." };
  const adult = await adultRecord(account);
  if (adult.consent.noticeVersion < getPrivacyNotice().version) return { ok: false, reason: "notice", message: "Read the privacy notice first." };
  return { ok: true, adult, account };
}

/** Where someone goes who can't be here yet, or at all. */
export function sendAway(reason: Extract<AdultAccess, { ok: false }>["reason"]): never {
  redirect({ "signed-out": "/login", student: "/home", password: "/new-password", notice: "/privacy/agree?next=/start" }[reason]);
}

/** The first line of a page any adult may open. */
export async function requireAdult(): Promise<{ adult: Adult; account: AccountSummary }> {
  const access = await adultAccess();
  return access.ok ? access : sendAway(access.reason);
}

/* ------------------------------------------------ parents */

export type ParentAccess =
  | { ok: true; adult: Adult; link: Guardian; child: { id: string; profile: StudentProfile; account: AccountSummary } }
  | { ok: false; reason: Extract<AdultAccess, { ok: false }>["reason"] | "not-found"; message: string };

const NO_CHILD = { ok: false, reason: "not-found", message: "That page can't be found." } as const;

/**
 * A parent and one child of theirs, looked up afresh each time: a link that ended a moment ago lets nobody in. A child who
 * is not theirs gets the same answer as one who doesn't exist. What of the child's a page may then show is decided by the
 * view functions, which name each thing they pass on.
 */
export async function parentAccess(childId: string): Promise<ParentAccess> {
  if (!schoolsAvailable()) return NO_CHILD;
  const access = await adultAccess();
  if (!access.ok) return access;
  const link = await guardianLink(access.adult.id, childId);
  if (!link) return NO_CHILD;
  const [profile, account] = await Promise.all([readProfileById(childId), accountForProfile(childId)]);
  return profile && account ? { ok: true, adult: access.adult, link, child: { id: childId, profile, account } } : NO_CHILD;
}

export async function requireParentOf(childId: string): Promise<Extract<ParentAccess, { ok: true }>> {
  const access = await parentAccess(childId);
  if (access.ok) return access;
  return access.reason === "not-found" ? notFound() : sendAway(access.reason);
}

/* ------------------------------------------------ the owner */

/** Whoever runs Mindspark: may approve schools. Given on the server by `npm run owner`, never by anything a browser sends. */
export async function ownerAccess(): Promise<{ ok: true; adult: Adult } | { ok: false }> {
  if (!schoolsAvailable()) return { ok: false };
  const access = await adultAccess();
  return access.ok && access.adult.owner ? { ok: true, adult: access.adult } : { ok: false };
}

/** Anyone else is told there is no such page. */
export async function requireOwner(): Promise<Adult> {
  const access = await ownerAccess();
  return access.ok ? access.adult : notFound();
}
