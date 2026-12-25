"use server";

import { redirect } from "next/navigation";
import { validateTeacherSignUp } from "@/lib/domain/auth/validation";
import { adultAccess } from "@/lib/server/adults/access";
import { signUpAnd } from "@/lib/server/adults/sign-up-and";
import { currentAccount } from "@/lib/server/auth";
import { requestIp } from "@/lib/server/auth/request-context";
import { dropInvite } from "@/lib/server/invites/keep";
import { schoolsAvailable } from "@/lib/server/schools/available";
import { acceptStaffInvite, lookAtStaffInvite } from "@/lib/server/schools/staff-invite";
import type { SchoolFormState } from "./school-actions";

const str = (value: unknown) => (typeof value === "string" ? value.slice(0, 400) : "");
const homeOf = ({ admin, schoolId }: { admin: boolean; schoolId: string }) => (admin ? `/school/${schoolId}` : "/teach");

/** Makes an account and takes up the invitation with it. */
export async function joinAsNew(code: string, _previous: SchoolFormState, form: FormData): Promise<SchoolFormState> {
  const values = { name: str(form.get("name")), identifier: str(form.get("identifier")) };
  if (await currentAccount()) return { errors: { form: "Someone is logged in on this browser already. Reload the page." }, values };
  if (!schoolsAvailable()) return { errors: { form: "That invitation doesn't work here." }, values };
  const adult = { ...values, password: str(form.get("password")), terms: form.get("terms") === "on" };
  const errors = validateTeacherSignUp({ ...adult, school: "" }) as Record<string, string>;
  if (Object.keys(errors).length > 0) return { errors, values };
  // Before any account is made: a guess at a code must not leave one behind.
  const look = await lookAtStaffInvite(str(code), await requestIp());
  if (!look.ok) return { errors: { form: look.message }, values };
  const made = await signUpAnd({ ...adult, country: look.invitation.school.country }, (who) => acceptStaffInvite(look.invitation.code, who));
  if (!made.ok) return { errors: made.errors, values };
  await dropInvite();
  redirect(homeOf(made));
}

/** An adult who is logged in says yes. */
export async function joinAsMe(code: string): Promise<{ ok: false; message: string }> {
  const access = await adultAccess();
  if (!access.ok) return { ok: false, message: access.message };
  if (!schoolsAvailable()) return { ok: false, message: "That invitation doesn't work here." };
  const look = await lookAtStaffInvite(str(code), access.adult.id);
  if (!look.ok) return look;
  const joined = await acceptStaffInvite(look.invitation.code, access.adult);
  if (!joined.ok) return joined;
  await dropInvite();
  redirect(homeOf(joined));
}
