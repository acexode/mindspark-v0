import "server-only";
import { firstNameOf } from "@/lib/domain/family/words";
import type { StudentProfile } from "@/lib/domain/student/types";
import { accountForProfile } from "@/lib/server/auth";
import type { AccountSummary } from "@/lib/server/auth/types";
import { countClosedTests } from "@/lib/server/classes/settle";
import { readProfileById } from "@/lib/server/profile/store";
import { placesOf } from "@/lib/server/schools/repo";

/** A linked child as their parent's pages read them. The link itself is checked by whoever asks (access.ts). */
export interface Child {
  id: string;
  /** What to call them: the first name they or their parent gave. */
  name: string;
  profile: StudentProfile;
  account: AccountSummary;
}

/**
 * A school's list may put the surname first, and nobody can tell from "Lawal Halima" which is which. So until the student
 * says what to call them, a name that came from the list is used whole.
 */
export async function calledName(childId: string, preferredName: string): Promise<string> {
  const fromList = (await placesOf(childId)).some(({ student }) => student.name === preferredName.trim());
  return fromList ? preferredName.trim() : firstNameOf(preferredName);
}

export async function childFor(childId: string): Promise<Child | null> {
  // A class test that has closed counts as study even if the student hasn't been back since.
  await countClosedTests(childId);
  const [profile, account] = await Promise.all([readProfileById(childId), accountForProfile(childId)]);
  return profile && account ? { id: childId, name: await calledName(childId, profile.preferredName), profile, account } : null;
}
