import "server-only";
import { getPrivacyNotice } from "@/lib/content/legal";
import type { Adult } from "@/lib/domain/adults/types";
import { signInAttemptKey } from "@/lib/domain/auth/rate-limit";
import { parentSight } from "@/lib/domain/family/sight";
import type { ParentAccess } from "@/lib/server/adults/access";
import { guardiansOf, setGuardianConsent } from "@/lib/server/adults/guardians";
import { resetPassword } from "@/lib/server/auth";
import { allowSignInAttempt } from "@/lib/server/auth/attempt-store";
import { inTransaction } from "@/lib/server/db/client";
import { deleteEverything } from "@/lib/server/erasure";
import { record } from "@/lib/server/schools/log";
import { oneTimePassword } from "./make-child";

/**
 * What a parent may do for a child at school. Each takes the pass from `parentAccess`, so it is always their own child, and
 * each refuses for a university student, who is an adult and does these alone.
 */
type Pass = Extract<ParentAccess, { ok: true }>;
export const mayCare = ({ child, link }: Pick<Pass, "child" | "link">): boolean => parentSight(child.profile.educationLevel, link.shares).care;
export const NOT_YOURS_TO_DO = "University students look after their own account, so this can only be done by them.";

/** A password that works once. The child is signed out everywhere and told who made it and when. Null: ask again in a minute. */
export async function newChildPassword({ adult, child }: Pass): Promise<string | null> {
  if (!(await allowSignInAttempt(signInAttemptKey("child-password", child.id)))) return null;
  const password = oneTimePassword();
  await inTransaction(async () => {
    if (!(await resetPassword(child.id, password))) throw new Error("no account to give a password to");
    await record({ action: "password-reset", said: `${adult.name} made a new one-time password for your account.`, actor: adult, aboutId: child.id });
  });
  return password;
}

export function giveConsent({ adult, child }: Pass, now = new Date()): Promise<boolean> {
  return setGuardianConsent(adult.id, child.id, { at: now.toISOString(), noticeVersion: getPrivacyNotice().version });
}

/** Everything the child has here, in every store, and their account. A school keeps its own list and record. */
export async function deleteChild({ child }: Pass): Promise<void> {
  await deleteEverything(child.id);
}

/** How many other adults lose sight of the child if the account goes. */
export async function otherAdults(adult: Pick<Adult, "id">, childId: string): Promise<number> {
  return (await guardiansOf(childId)).filter((g) => g.adultId !== adult.id).length;
}
