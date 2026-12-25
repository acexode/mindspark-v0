import "server-only";
import { grantWords } from "@/lib/domain/schools/staff-rules";
import type { School } from "@/lib/domain/schools/types";
import { lookAtInvite, spendInvite } from "./invites";
import { record } from "./log";
import { allOrNothing, lockSchool, Refused, type Outcome } from "./outcome";
import { forSchool } from "./repo";
import { syncClass } from "./rooms";
import { namedClasses, subjectNamesOf } from "./view";

/** An invitation to work at a school, from the side of the person who was sent it. */
export interface StaffInvitation {
  code: string;
  /** The name the administrator typed. */
  name: string;
  school: Pick<School, "id" | "name" | "town" | "region" | "country">;
  /** Who sent it. */
  from: string;
  /** Follows "as": "class teacher of …". */
  as: string;
}

const NO_USE = "That invitation doesn't work. It may have been used already, cancelled or run out. Ask the school for a new one.";

/** `who`: whose tries are counted, a profile id or an address. */
export async function lookAtStaffInvite(raw: string, who: string): Promise<Outcome<{ invitation: StaffInvitation }>> {
  const look = await lookAtInvite("staff", raw, who);
  if (!look.ok) return { ok: false, message: look.message.includes("tries") ? look.message : NO_USE };
  const { grant, schoolId, createdBy } = look.invite;
  if (grant.kind !== "staff" || !schoolId) return { ok: false, message: NO_USE };
  const repo = forSchool(schoolId);
  const [school, from] = await Promise.all([repo.school(), repo.staffByProfile(createdBy)]);
  if (school?.status !== "approved") return { ok: false, message: NO_USE };
  const { id, name, town, region, country } = school;
  const as = grantWords(grant, { classes: new Map((await namedClasses(school, repo)).map((c) => [c.id, c.name])), subjects: subjectNamesOf(school) });
  return { ok: true, invitation: { code: look.code, name: grant.name, school: { id, name, town, region, country }, from: from?.name ?? "The school", as } };
}

/** Uses the invitation: the code, the place on the staff list, their classes and the record all happen, or none do. */
export function acceptStaffInvite(code: string, adult: { id: string; name: string }): Promise<Outcome<{ schoolId: string; admin: boolean }>> {
  return allOrNothing(async () => {
    const invite = await spendInvite("staff", code);
    if (!invite || invite.grant.kind !== "staff" || !invite.schoolId) throw new Refused(NO_USE);
    const { grant, schoolId } = invite;
    await lockSchool(schoolId);
    const repo = forSchool(schoolId);
    const [school, before] = [await repo.school(), await repo.staffByProfile(adult.id)];
    if (school?.status !== "approved") throw new Refused(NO_USE);
    if (before && !before.leftAt) throw new Refused(`You already work at ${school.name}. The invitation has not been used up.`);
    const staff = await repo.addStaff({ profileId: adult.id, name: adult.name, admin: grant.admin });

    const [teaching, classes] = [await repo.teaching(), await repo.classes()];
    const changed = new Set<string>();
    for (const { classId, subjectKey } of grant.teaches ?? []) {
      // Somebody else may have been given it since the invitation was written.
      if (!teaching.some((t) => t.classId === classId && t.subjectKey === subjectKey && !t.staffId)) continue;
      await repo.setTeaching({ classId, subjectKey, staffId: staff.id });
      changed.add(classId);
    }
    const own = classes.find((c) => c.id === grant.classTeacherOf && !c.classTeacherId);
    if (own) await repo.changeClass(own.id, { classTeacherId: staff.id });
    for (const classId of changed) await syncClass(repo, classId);
    const called = grant.name === adult.name ? "" : ` (invited as ${grant.name})`;
    await record({ action: "staff-joined", said: `Joined the staff${grant.admin ? " as an administrator" : ""}${called}`, actor: { id: adult.id, name: adult.name }, schoolId });
    return { schoolId, admin: grant.admin };
  });
}
