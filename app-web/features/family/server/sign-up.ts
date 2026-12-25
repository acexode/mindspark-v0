"use server";

import { redirect } from "next/navigation";
import { confirmPath } from "@/lib/domain/invites/invite";
import { signUpAdult } from "@/lib/server/adults/sign-up";
import { keptInvite } from "@/lib/server/invites/keep";
import { schoolsAvailable } from "@/lib/server/schools/available";

export interface ParentSignUpState {
  errors?: Record<string, string>;
  values?: { name: string; identifier: string };
}

const text = (form: FormData, key: string, max = 320) => String(form.get(key) ?? "").slice(0, max);

/** Open to anyone, like the student's own sign-up. The rate limit is in `signUp` itself. */
export async function parentSignUp(_previous: ParentSignUpState, form: FormData): Promise<ParentSignUpState> {
  const values = { name: text(form, "name"), identifier: text(form, "identifier") };
  if (!schoolsAvailable()) return { errors: { form: "Parents can't sign up here." }, values };
  const outcome = await signUpAdult({ ...values, password: text(form, "password", 1_000), terms: form.get("terms") === "on" });
  if (!outcome.ok) return { errors: outcome.errors, values };
  // Someone who came with a code goes back to it; anyone else says how they'd like to add their child.
  const invite = await keptInvite();
  redirect(invite?.kind === "family" ? confirmPath(invite) : "/family/add");
}
