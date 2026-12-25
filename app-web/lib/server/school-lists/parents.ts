import "server-only";
import type { SchoolStudent } from "@/lib/domain/schools/types";
import { adultRecord } from "@/lib/server/adults/access";
import { guardianLink, guardiansOf, unlinkGuardian } from "@/lib/server/adults/guardians";
import { accountForProfile } from "@/lib/server/auth";
import { inTransaction } from "@/lib/server/db/client";
import { record } from "@/lib/server/schools/log";
import type { ListPass, Outcome } from "./access";

/**
 * The adults a school linked to a student with its own codes, so that a code given to the wrong person can be undone: a
 * secondary student can't take an adult off alone (docs/schools-design.md §1, decision 7). A link the family made itself is
 * not the school's to see or end; for those there is scripts/unlink-parent.ts.
 */
export interface LinkedAdult {
  id: string;
  name: string;
  linkedAt: string;
}

const ours = (student: SchoolStudent) => !student.leftAt && student.profileId && (student.madeBySchool || student.agreedAt) ? student.profileId : null;

const nameOf = async (adultId: string) => {
  const account = await accountForProfile(adultId);
  return account ? (await adultRecord(account)).name : "A parent";
};

export async function adultsWeLinked(student: SchoolStudent): Promise<LinkedAdult[]> {
  const childId = ours(student);
  if (!childId) return [];
  const links = (await guardiansOf(childId)).filter((g) => g.via === "school");
  return Promise.all(links.map(async (g) => ({ id: g.adultId, name: await nameOf(g.adultId), linkedAt: g.linkedAt })));
}

export async function removeLinked(pass: ListPass, student: SchoolStudent, adultId: string): Promise<Outcome> {
  const childId = ours(student);
  const link = childId ? await guardianLink(adultId, childId) : null;
  if (!childId || link?.via !== "school") return { ok: false, message: "They aren't linked any more. Reload the page to see who is." };
  const name = await nameOf(adultId);
  await inTransaction(async () => {
    if (!(await unlinkGuardian(adultId, childId))) return;
    await record({
      action: "guardian-removed",
      said: `${name} is no longer linked to ${student.name} as a parent or guardian, and can't see their progress any more.`,
      actor: { id: pass.adult.id, name: pass.adult.name },
      aboutId: childId,
      schoolId: pass.school.id,
    });
  });
  return { ok: true };
}
