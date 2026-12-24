"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCountry } from "@/lib/content/countries";
import { inviteLink } from "@/lib/server/invites/address";
import { schoolAccess } from "@/lib/server/schools/access";
import * as staff from "@/lib/server/schools/staff";
import type { ActionResult } from "./school-actions";

const str = (value: unknown) => (typeof value === "string" ? value.slice(0, 400) : "");

function refresh<T extends { ok: boolean }>(schoolId: string, result: T): T {
  if (result.ok) {
    revalidatePath(`/school/${schoolId}`, "layout");
    revalidatePath("/teach", "layout");
  }
  return result;
}

/** An invitation as it is shown, this once. `link` is missing when nobody else could reach this server. */
export interface MadeInvite {
  name: string;
  code: string;
  link?: string;
  until: string;
}
export type InviteResult = { ok: true; invite: MadeInvite } | { ok: false; message: string };

async function shown(school: { country: string }, made: { code: string; name: string; expiresAt: string }): Promise<MadeInvite> {
  const until = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: getCountry(school.country).timeZone }).format(Date.parse(made.expiresAt));
  return { name: made.name, code: made.code, link: inviteLink(await headers(), { kind: "staff", code: made.code }), until };
}

const newStaffSchema = z.object({
  name: z.string().max(200),
  admin: z.boolean(),
  classTeacherOf: z.string().max(60).optional(),
  teaches: z.array(z.object({ classId: z.string().max(60), subjectKey: z.string().max(60) })).max(300),
});

export async function inviteStaff(schoolId: string, input: unknown): Promise<InviteResult> {
  const access = await schoolAccess(str(schoolId), "admin-approved");
  if (!access.ok) return access;
  const read = newStaffSchema.safeParse(input);
  if (!read.success) return { ok: false, message: "That couldn't be read. Reload the page and try again." };
  const made = refresh(access.school.id, await staff.inviteStaff(access, read.data));
  return made.ok ? { ok: true, invite: await shown(access.school, made) } : made;
}

export async function replaceInvite(schoolId: string, inviteId: string): Promise<InviteResult> {
  const access = await schoolAccess(str(schoolId), "admin-approved");
  if (!access.ok) return access;
  const made = refresh(access.school.id, await staff.replaceInvite(access, str(inviteId)));
  return made.ok ? { ok: true, invite: await shown(access.school, made) } : made;
}

export async function cancelInvite(schoolId: string, inviteId: string): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  return access.ok ? refresh(access.school.id, await staff.cancelInvite(access, str(inviteId))) : access;
}

export async function setAdmin(schoolId: string, staffId: string, admin: boolean): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const done = refresh(access.school.id, await staff.setAdmin(access, str(staffId), admin === true));
  // They have just closed these pages to themselves.
  if (done.ok && admin !== true && access.staff.id === staffId) redirect("/start");
  return done;
}

export async function endAccess(schoolId: string, staffId: string, handTo: string | null): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const done = refresh(access.school.id, await staff.endAccess(access, str(staffId), str(handTo) || null));
  if (!done.ok) return done;
  redirect(access.staff.id === staffId ? "/start" : `/school/${access.school.id}/staff`);
}

export async function giveClasses(schoolId: string, staffId: string, work: unknown): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const read = newStaffSchema.shape.teaches.safeParse(work);
  if (!read.success || read.data.length === 0) return { ok: false, message: "Choose at least one class." };
  return refresh(access.school.id, await staff.giveClasses(access, str(staffId), read.data));
}
