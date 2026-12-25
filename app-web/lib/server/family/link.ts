import "server-only";
import { getPrivacyNotice } from "@/lib/content/legal";
import type { Adult } from "@/lib/domain/adults/types";
import { firstNameOf } from "@/lib/domain/family/words";
import { NO_SHARES } from "@/lib/domain/schools/types";
import type { EducationLevel } from "@/lib/domain/student/types";
import { guardianLink, linkGuardian, unlinkGuardian } from "@/lib/server/adults/guardians";
import { calledName } from "@/lib/server/adults/child";
import { accountForProfile } from "@/lib/server/auth";
import { inTransaction } from "@/lib/server/db/client";
import { readProfileById } from "@/lib/server/profile/store";
import { lookAtInvite, spendInvite } from "@/lib/server/schools/invites";
import { record } from "@/lib/server/schools/log";

/** Linking an adult to a child with a one-use code, and ending it. */
export interface FamilyInvite {
  code: string;
  childId: string;
  /** First name only, unless it is a school's slip, which has the whole name printed on it already. */
  childName: string;
  level: EducationLevel;
  fromSchool: boolean;
}

const BAD_CODE = "That code doesn't work. It may have been used already or run out. Ask for a new one.";

/** Who a code is for. `who` is what tries are counted against: a profile id, or an address when nobody is logged in. */
export async function lookAtFamilyCode(raw: string, who: string): Promise<{ ok: true; invite: FamilyInvite } | { ok: false; message: string }> {
  const look = await lookAtInvite("guardian", raw, who);
  if (!look.ok) return look;
  const { childId, grant, schoolId } = look.invite;
  const [profile, account] = childId ? await Promise.all([readProfileById(childId), accountForProfile(childId)]) : [null, null];
  if (!childId || !profile || !account || grant.kind !== "guardian") return { ok: false, message: BAD_CODE };
  return { ok: true, invite: { code: look.code, childId, childName: schoolId ? await calledName(childId, profile.preferredName) : firstNameOf(grant.childName || profile.preferredName), level: profile.educationLevel, fromSchool: schoolId !== null } };
}

class Stop extends Error {}

/** Uses the code, links the two and tells the child, all or nothing. */
export async function acceptFamilyCode(adult: Adult, raw: string, agreed: boolean, now = new Date()): Promise<{ ok: true; childId: string } | { ok: false; message: string; tick?: true }> {
  const look = await lookAtFamilyCode(raw, adult.id);
  if (!look.ok) return look;
  const { childId, childName, level, fromSchool, code } = look.invite;
  // Someone already linked gets nothing from the code, so it is left for whoever it was meant for.
  if (await guardianLink(adult.id, childId)) return { ok: true, childId };
  const secondary = level === "secondary";
  if (secondary && !agreed) return { ok: false, message: "Read the privacy notice and tick the box to continue.", tick: true };
  try {
    await inTransaction(async () => {
      if (!(await spendInvite("guardian", code))) throw new Stop(BAD_CODE);
      const linked = await linkGuardian({
        adultId: adult.id,
        childId,
        via: fromSchool ? "school" : "child",
        shares: secondary ? null : NO_SHARES,
        consent: secondary ? { at: now.toISOString(), noticeVersion: getPrivacyNotice().version } : null,
      });
      if (linked === "full") throw new Stop(`${childName} already has four adults linked, which is the most there can be. One of them has to unlink first.`);
      await record({
        action: "guardian-linked",
        said: `${adult.name} is now linked to you as a parent or guardian${fromSchool ? ", with the code from your school" : ""}.`,
        actor: adult,
        aboutId: childId,
      });
    });
  } catch (error) {
    if (error instanceof Stop) return { ok: false, message: error.message };
    throw error;
  }
  return { ok: true, childId };
}

/** A parent takes themselves off. The child's account is untouched, whoever made it. */
export async function leaveChild(adult: Adult, childId: string): Promise<boolean> {
  return inTransaction(async () => {
    if (!(await unlinkGuardian(adult.id, childId))) return false;
    await record({ action: "guardian-removed", said: `${adult.name} is no longer linked to you, and can't see your progress any more.`, actor: adult, aboutId: childId });
    return true;
  });
}
