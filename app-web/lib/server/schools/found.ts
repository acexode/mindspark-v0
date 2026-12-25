import "server-only";
import { calendarErrors, type CalendarErrors } from "@/lib/domain/schools/calendar";
import { letterheadErrors, readLetterhead, type LetterheadErrors } from "@/lib/domain/schools/letterhead";
import { readSchoolDetails, schoolDetailErrors, type SchoolDetailErrors, type SchoolDetails } from "@/lib/domain/schools/form";
import type { SetupStep } from "@/lib/domain/schools/setup";
import type { School, SchoolCalendar } from "@/lib/domain/schools/types";
import { getCountry } from "@/lib/content/countries";
import { MAX_LOGO_LENGTH, normaliseSchool } from "@/lib/domain/report/branding";
import type { SchoolPass } from "./access";
import { actorOf } from "./classes";
import { record } from "./log";
import { allOrNothing, Refused, type Outcome } from "./outcome";
import { forSchool, insertSchool, workplacesOf } from "./repo";

/** A school's own facts: signing it up, and changing them later. */
const MAX_WAITING = 3;

/** Puts a school on the owner's list, with this person as its first administrator. */
export function foundSchool(adult: { id: string; name: string }, details: SchoolDetails, country: string, role: string): Promise<Outcome<{ schoolId: string }>> {
  return allOrNothing(async () => {
    const waiting = (await workplacesOf(adult.id)).filter(({ school }) => school.status === "waiting");
    if (waiting.length >= MAX_WAITING) throw new Refused(`You already have ${MAX_WAITING} schools waiting for our call. We'll get to those first.`);
    const school = await insertSchool({ ...details, country });
    await forSchool(school.id).addStaff({ profileId: adult.id, name: adult.name, admin: true });
    // The owner reads this before phoning (owner.ts).
    await record({ action: "school-signed-up", said: `Signed the school up as ${role}`, actor: adult, schoolId: school.id });
    return { schoolId: school.id };
  });
}

export async function saveDetails(pass: SchoolPass, raw: Record<keyof SchoolDetails, unknown>): Promise<{ ok: true } | { ok: false; errors: SchoolDetailErrors }> {
  const { repo, school } = pass;
  const next = readSchoolDetails(raw);
  const errors = schoolDetailErrors(next, getCountry(school.country));
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const labels: Record<keyof SchoolDetails, string> = { name: "name", region: getCountry(school.country).region.label.toLowerCase(), town: "town", phone: "phone number" };
  const changed = (Object.keys(labels) as Array<keyof SchoolDetails>).filter((k) => next[k] !== school[k]);
  if (changed.length === 0) return { ok: true };
  await allOrNothing(async () => {
    await repo.changeSchool({ ...next, ...(school.letterhead.phone ? { letterhead: { ...school.letterhead, phone: next.phone } } : {}) });
    for (const key of changed) await record({ action: "school-changed", said: `Changed the school's ${labels[key]} from ${school[key]} to ${next[key]}`, actor: actorOf(pass), schoolId: school.id });
    return {};
  });
  return { ok: true };
}

/** What report sheets say under the school's name, from the next ones published. */
export async function saveLetterhead(pass: SchoolPass, raw: { motto: unknown; address: unknown; email: unknown; showPhone: boolean }): Promise<{ ok: true } | { ok: false; errors: LetterheadErrors }> {
  const letterhead = readLetterhead(raw, raw.showPhone ? pass.school.phone : null);
  const errors = letterheadErrors(letterhead);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  await allOrNothing(async () => {
    await pass.repo.changeSchool({ letterhead });
    await record({ action: "school-changed", said: "Changed what report sheets say at the top", actor: actorOf(pass), schoolId: pass.school.id });
    return {};
  });
  return { ok: true };
}

/** The badge that goes on slips and reports. Null takes it away. */
export function saveLogo(pass: SchoolPass, raw: unknown): Promise<Outcome> {
  return allOrNothing(async () => {
    const logo = raw === null ? null : normaliseSchool({ name: pass.school.name, logo: raw })?.logo;
    if (logo === undefined) throw new Refused(typeof raw === "string" && raw.length > MAX_LOGO_LENGTH ? "That picture is too big. Try a smaller one." : "Use a PNG, JPG or WebP picture.");
    await pass.repo.changeSchool({ logo });
    await record({ action: "school-changed", said: logo ? "Changed the school's logo" : "Took the school's logo away", actor: actorOf(pass), schoolId: pass.school.id });
    return {};
  });
}

export async function saveCalendar(pass: SchoolPass, calendar: SchoolCalendar): Promise<{ ok: true } | { ok: false; errors: CalendarErrors }> {
  const { terms, yearLabel } = getCountry(pass.school.country);
  const errors = calendarErrors(calendar, terms.length, yearLabel);
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  await allOrNothing(async () => {
    await pass.repo.changeSchool({ calendar, setup: { ...pass.school.setup, calendar: "done" } });
    await record({ action: "school-changed", said: `Set the dates of ${terms[calendar.term]}, ${calendar.year}`, actor: actorOf(pass), schoolId: pass.school.id });
    return {};
  });
  return { ok: true };
}

export async function markStep({ repo }: SchoolPass, step: SetupStep, as: "done" | "skipped"): Promise<void> {
  const setup: School["setup"] = (await repo.school())?.setup ?? {};
  await repo.changeSchool({ setup: { ...setup, [step]: as } });
}
