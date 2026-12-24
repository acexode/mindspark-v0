import "server-only";
import { plural } from "@/lib/domain/classes/labels";
import { LIMITS, textProblem, tidy } from "@/lib/domain/classes/words";
import { grantWords, isOnlyAdmin, listWords, onDeparture, ONLY_ADMIN } from "@/lib/domain/schools/staff-rules";
import type { InviteGrant, School, Staff } from "@/lib/domain/schools/types";
import type { SchoolPass } from "./access";
import { actorOf } from "./classes";
import { createInvite } from "./invites";
import { record } from "./log";
import { allOrNothing, lockSchool, Refused, type Outcome } from "./outcome";
import { decideSchool, forSchool, workplacesOf, type SchoolRepo } from "./repo";
import { syncClass } from "./rooms";
import { namedClasses, subjectNamesOf } from "./view";

/** Who works at a school: inviting them, what they may do, and how they leave. */
const MAX_OPEN_INVITES = 150;
const GONE = "That person can't be found. Reload the page.";

type StaffGrant = Extract<InviteGrant, { kind: "staff" }>;
export type NewStaff = Omit<StaffGrant, "kind">;

export function inviteStaff(pass: SchoolPass, input: NewStaff): Promise<Outcome<{ code: string; name: string; expiresAt: string }>> {
  const { repo, school } = pass;
  const name = tidy(input.name);
  return allOrNothing(async () => {
    const problem = textProblem(name, "Their name", LIMITS.teacherName);
    if (problem) throw new Refused(problem);
    const [classes, teaching, invites] = await Promise.all([namedClasses(school, repo), repo.teaching(), repo.openInvites()]);
    if (invites.filter((i) => i.kind === "staff").length >= MAX_OPEN_INVITES) throw new Refused("There are too many unused invitations. Cancel some first.");
    const teaches = (input.teaches ?? []).filter((w) => teaching.some((t) => t.classId === w.classId && t.subjectKey === w.subjectKey));
    const own = classes.find((c) => c.id === input.classTeacherOf)?.id;
    const grant: StaffGrant = { kind: "staff", name, admin: input.admin, ...(teaches.length > 0 ? { teaches } : {}), ...(own ? { classTeacherOf: own } : {}) };
    const { code, expiresAt } = await createInvite({ grant, createdBy: pass.adult.id, schoolId: school.id });
    const as = grantWords(grant, { classes: new Map(classes.map((c) => [c.id, c.name])), subjects: subjectNamesOf(school) });
    await record({ action: "staff-invited", said: `Invited ${name} as ${as}`, actor: actorOf(pass), schoolId: school.id });
    return { code, name, expiresAt };
  });
}

async function openStaffInvite(repo: SchoolRepo, id: string) {
  const invite = (await repo.openInvites()).find((i) => i.id === id && i.kind === "staff");
  if (!invite || invite.grant.kind !== "staff") throw new Refused("That invitation has been used or cancelled already.");
  return { ...invite, grant: invite.grant };
}

export function cancelInvite(pass: SchoolPass, id: string): Promise<Outcome> {
  return allOrNothing(async () => {
    const { grant } = await openStaffInvite(pass.repo, id);
    await pass.repo.dropInvite(id);
    await record({ action: "staff-changed", said: `Cancelled the invitation for ${grant.name}`, actor: actorOf(pass), schoolId: pass.school.id });
    return {};
  });
}

/** A new link in place of one that was lost or ran out. The old one stops working. */
export function replaceInvite(pass: SchoolPass, id: string): Promise<Outcome<{ code: string; name: string; expiresAt: string }>> {
  return allOrNothing(async () => {
    const { grant } = await openStaffInvite(pass.repo, id);
    await pass.repo.dropInvite(id);
    const made = await inviteStaff(pass, grant);
    if (!made.ok) throw new Refused(made.message);
    return made;
  });
}

/** Someone whose rights shrink must not have left themselves a way back in. */
async function dropInvitesFrom(repo: SchoolRepo, profileId: string | null) {
  if (!profileId) return;
  for (const invite of await repo.openInvites()) if (invite.kind === "staff" && invite.createdBy === profileId) await repo.dropInvite(invite.id);
}

export function setAdmin(pass: SchoolPass, staffId: string, admin: boolean): Promise<Outcome> {
  const { repo } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const staff = await repo.staff();
    const them = staff.find((s) => s.id === staffId);
    if (!them) throw new Refused(GONE);
    if (them.admin === admin) return {};
    if (!admin && isOnlyAdmin(staff, staffId)) throw new Refused(ONLY_ADMIN);
    await repo.changeStaff(staffId, { admin });
    if (!admin) await dropInvitesFrom(repo, them.profileId);
    await record({ action: "staff-changed", said: admin ? `Made ${them.name} an administrator` : `${them.name} is no longer an administrator`, actor: actorOf(pass), schoolId: repo.schoolId });
    return {};
  });
}

/** Gives someone subjects that nobody teaches yet. One taken in the meantime is left with whoever has it. */
export function giveClasses(pass: SchoolPass, staffId: string, work: ReadonlyArray<{ classId: string; subjectKey: string }>): Promise<Outcome> {
  const { repo, school } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const [them, teaching, classes] = [await repo.staffById(staffId), await repo.teaching(), await namedClasses(school, repo)];
    if (!them || them.leftAt) throw new Refused(GONE);
    const free = teaching.filter((t) => !t.staffId && work.some((w) => w.classId === t.classId && w.subjectKey === t.subjectKey));
    if (free.length === 0) throw new Refused("Somebody has been given those already. Reload the page.");
    for (const { classId, subjectKey } of free) await repo.setTeaching({ classId, subjectKey, staffId });
    for (const classId of new Set(free.map((t) => t.classId))) await syncClass(repo, classId);
    const names = subjectNamesOf(school);
    const what = free.map((t) => `${classes.find((c) => c.id === t.classId)?.name} ${names.get(t.subjectKey)}`);
    await record({ action: "class-handed-over", said: `Gave ${what.length > 5 ? plural(what.length, "class", "classes") : listWords(what)} to ${them.name}`, actor: actorOf(pass), schoolId: school.id });
    return {};
  });
}

/** Everything that happens when someone stops working at a school. In the caller's transaction, with the school locked. */
async function leave(school: School, repo: SchoolRepo, them: Staff, handTo: Staff | null, actor: { id: string; name: string }) {
  const [classes, theirs] = [await namedClasses(school, repo), await repo.teaching({ staffId: them.id })];
  const own = classes.filter((c) => c.classTeacherId === them.id);
  for (const { classId, subjectKey } of theirs) await repo.setTeaching({ classId, subjectKey, staffId: handTo?.id ?? null });
  for (const c of own) await repo.changeClass(c.id, { classTeacherId: handTo?.id ?? null });
  await repo.changeStaff(them.id, { leftAt: new Date().toISOString(), admin: false });
  await dropInvitesFrom(repo, them.profileId);
  for (const classId of new Set(theirs.map((t) => t.classId))) await syncClass(repo, classId);
  const names = subjectNamesOf(school);
  const had = [...theirs.map((t) => `${classes.find((c) => c.id === t.classId)?.name} ${names.get(t.subjectKey)}`), ...own.map((c) => `class teacher of ${c.name}`)];
  const what = had.length > 4 ? plural(had.length, "job") : listWords(had);
  const then = had.length === 0 ? "" : handTo ? `. ${handTo.name} takes over: ${what}` : `. Nobody has these yet: ${what}`;
  await record({ action: "staff-left", said: `${them.name} no longer works here${then}`, actor, schoolId: school.id });
}

export function endAccess(pass: SchoolPass, staffId: string, handTo: string | null): Promise<Outcome> {
  const { repo } = pass;
  return allOrNothing(async () => {
    await lockSchool(repo.schoolId);
    const [school, staff] = [await repo.school(), await repo.staff()];
    const them = staff.find((s) => s.id === staffId);
    const next = handTo ? staff.find((s) => s.id === handTo && s.id !== staffId) : null;
    if (!school || !them) throw new Refused(GONE);
    if (next === undefined) throw new Refused("Choose someone who still works here to take their classes.");
    if (isOnlyAdmin(staff, staffId)) throw new Refused(ONLY_ADMIN);
    await leave(school, repo, them, next, actorOf(pass));
    return {};
  });
}

/* ------------------------------------------------ an adult deleting their account */

export interface Departure {
  school: School;
  outcome: ReturnType<typeof onDeparture>;
}

async function departure(school: School, repo: SchoolRepo, staffId: string): Promise<Departure> {
  return { school, outcome: onDeparture(school.status, await repo.staff(), staffId, (await repo.students()).length) };
}

/** What each of an adult's schools would lose, to show before they delete their account. */
export async function departuresOf(adultId: string): Promise<Departure[]> {
  const places = (await workplacesOf(adultId)).filter(({ school }) => school.status === "waiting" || school.status === "approved");
  return Promise.all(places.map(({ school, staff }) => departure(school, forSchool(school.id), staff.id)));
}

/** Takes them off every staff list, handing nothing over, or refuses if a school would be left with no administrator. */
export function leaveSchools(adultId: string): Promise<Outcome> {
  return allOrNothing(async () => {
    for (const { school } of await departuresOf(adultId)) {
      const repo = forSchool(school.id);
      await lockSchool(school.id);
      const them = await repo.staffByProfile(adultId);
      if (!them || them.leftAt) continue;
      const { outcome } = await departure(school, repo, them.id);
      if (outcome === "blocked") throw new Refused(`You're the only administrator of ${school.name}. Make someone else one first. Nothing has been deleted.`);
      await leave(school, repo, them, null, { id: adultId, name: them.name });
      if (outcome === "closes") {
        await decideSchool(school.id, "closed", adultId);
        await record({ action: "school-decided", said: "Closed the school: its only administrator deleted their account", actor: { id: adultId, name: them.name }, schoolId: school.id });
      }
    }
    return {};
  });
}

/** A new name goes on every staff list they are on. */
export async function renameEverywhere(adultId: string, name: string): Promise<void> {
  for (const { school, staff } of await workplacesOf(adultId)) await forSchool(school.id).changeStaff(staff.id, { name });
}

/** Who to ask for a class: the administrators of the schools this person works at. */
export async function whoToAsk(adultId: string): Promise<Array<{ school: string; names: string[] }>> {
  const places = (await workplacesOf(adultId)).filter(({ school }) => school.status === "approved");
  return Promise.all(places.map(async ({ school }) => ({ school: school.name, names: (await forSchool(school.id).staff()).filter((s) => s.admin && s.profileId !== adultId).map((s) => s.name) })));
}
