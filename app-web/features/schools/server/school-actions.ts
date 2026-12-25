"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCountries, openCountries } from "@/lib/content/countries";
import type { CalendarErrors } from "@/lib/domain/schools/calendar";
import { readSchoolDetails, roleProblem, schoolDetailErrors } from "@/lib/domain/schools/form";
import { isSetupStep, SETUP_STEPS } from "@/lib/domain/schools/setup";
import { tidy } from "@/lib/domain/classes/words";
import { validateTeacherSignUp } from "@/lib/domain/auth/validation";
import { adultAccess } from "@/lib/server/adults/access";
import { signUpAnd } from "@/lib/server/adults/sign-up-and";
import { currentAccount } from "@/lib/server/auth";
import { schoolAccess } from "@/lib/server/schools/access";
import { schoolsAvailable } from "@/lib/server/schools/available";
import * as schools from "@/lib/server/schools/found";

export interface SchoolFormState {
  errors?: Record<string, string>;
  /** Echoed back so a failed try keeps what was typed. Never the password. */
  values?: Record<string, string>;
  saved?: boolean;
}
export type ActionResult = { ok: true } | { ok: false; message: string };

const str = (value: unknown) => (typeof value === "string" ? value.slice(0, 400) : "");
const FIELDS = ["school", "country", "region", "town", "phone", "role", "name", "identifier"] as const;
const typed = (form: FormData) => Object.fromEntries(FIELDS.map((f) => [f, str(form.get(f))]));

/** The school's half of either form, checked. Only a country that is open can be chosen. */
function readSchool(form: FormData) {
  const country = openCountries().find((c) => c.code === str(form.get("country"))) ?? (openCountries().length === 1 ? openCountries()[0] : undefined);
  const details = readSchoolDetails({ name: form.get("school"), region: form.get("region"), town: form.get("town"), phone: form.get("phone") });
  const role = tidy(form.get("role"));
  const { name, ...rest } = schoolDetailErrors(details, country ?? getCountries()[0]!);
  const errors: Record<string, string> = { ...rest };
  if (name) errors.school = name;
  if (!country) errors.country = "Choose the country.";
  const job = roleProblem(role);
  if (job) errors.role = job;
  return { country: country?.code ?? "", details, role, errors };
}

/** A new school and its first administrator, together. */
export async function signUpSchool(_previous: SchoolFormState, form: FormData): Promise<SchoolFormState> {
  const values = typed(form);
  if (!schoolsAvailable()) return { errors: { form: "Schools can't sign up on this computer." }, values };
  if (await currentAccount()) redirect("/start");
  const { country, details, role, errors } = readSchool(form);
  const adult = { name: str(form.get("name")), identifier: str(form.get("identifier")), password: str(form.get("password")), terms: form.get("terms") === "on", country };
  Object.assign(errors, validateTeacherSignUp({ ...adult, school: "" }));
  if (Object.keys(errors).length > 0) return { errors, values };
  const made = await signUpAnd(adult, (who) => schools.foundSchool(who, details, country, role));
  if (!made.ok) return { errors: made.errors, values };
  redirect(`/school/${made.schoolId}`);
}

/** Another school, by an adult who already has an account. */
export async function addSchool(_previous: SchoolFormState, form: FormData): Promise<SchoolFormState> {
  const values = typed(form);
  const access = await adultAccess();
  if (!access.ok || !schoolsAvailable()) return { errors: { form: access.ok ? "Schools can't sign up on this computer." : access.message }, values };
  const { country, details, role, errors } = readSchool(form);
  if (Object.keys(errors).length > 0) return { errors, values };
  const made = await schools.foundSchool(access.adult, details, country, role);
  if (!made.ok) return { errors: { form: made.message }, values };
  redirect(`/school/${made.schoolId}`);
}

export async function saveDetails(schoolId: string, _previous: SchoolFormState, form: FormData): Promise<SchoolFormState> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return { errors: { form: access.message }, values: typed(form) };
  const saved = await schools.saveDetails(access, { name: form.get("school"), region: form.get("region"), town: form.get("town"), phone: form.get("phone") });
  if (!saved.ok) {
    const { name, ...errors } = saved.errors;
    return { errors: { ...errors, ...(name ? { school: name } : {}) }, values: typed(form) };
  }
  revalidatePath(`/school/${access.school.id}`, "layout");
  return { saved: true, values: typed(form) };
}

export async function saveLetterhead(schoolId: string, _previous: SchoolFormState, form: FormData): Promise<SchoolFormState> {
  const values = { motto: str(form.get("motto")), address: str(form.get("address")), email: str(form.get("email")), showPhone: str(form.get("showPhone")) };
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return { errors: { form: access.message }, values };
  const saved = await schools.saveLetterhead(access, { ...values, showPhone: values.showPhone === "on" });
  if (!saved.ok) return { errors: saved.errors, values };
  revalidatePath(`/school/${access.school.id}`, "layout");
  return { saved: true, values };
}

export async function saveLogo(schoolId: string, logo: string | null): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  const saved = await schools.saveLogo(access, logo);
  if (saved.ok) revalidatePath(`/school/${access.school.id}`, "layout");
  return saved;
}

export interface CalendarState {
  errors?: CalendarErrors & { form?: string };
  saved?: boolean;
}

export async function saveCalendar(schoolId: string, _previous: CalendarState, form: FormData): Promise<CalendarState> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return { errors: { form: access.message } };
  const term = str(form.get("term"));
  const saved = await schools.saveCalendar(access, { year: str(form.get("year")), term: term === "" ? -1 : Number(term), startsOn: str(form.get("startsOn")), endsOn: str(form.get("endsOn")) });
  if (!saved.ok) return { errors: saved.errors };
  revalidatePath(`/school/${access.school.id}`, "layout");
  if (form.get("setup") === "1") redirect(`/school/${access.school.id}`);
  return { saved: true };
}

/** Leaves a step of the set-up, finished or not, and goes on to the next. */
export async function leaveStep(schoolId: string, step: string, as: "done" | "skipped"): Promise<ActionResult> {
  const access = await schoolAccess(str(schoolId), "admin");
  if (!access.ok) return access;
  if (!isSetupStep(step)) return { ok: false, message: "That step isn't part of the set-up." };
  if (access.school.status !== "approved" && SETUP_STEPS.indexOf(step) >= SETUP_STEPS.indexOf("staff")) return { ok: false, message: "This step opens once we've phoned the school and approved it." };
  await schools.markStep(access, step, as === "done" ? "done" : "skipped");
  revalidatePath(`/school/${access.school.id}`);
  redirect(`/school/${access.school.id}`);
}
