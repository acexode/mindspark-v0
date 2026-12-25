"use client";

import Link from "next/link";
import { useActionState } from "react";
import { At, User, Warning } from "@phosphor-icons/react";
import { PasswordField } from "@/features/auth/components/password-field";
import { TextField } from "@/features/auth/components/text-field";
import { ConsentChecks } from "@/features/privacy/components/consent-checks";
import { addSchool, signUpSchool, type SchoolFormState } from "@/features/schools/server/school-actions";
import { LIMITS } from "@/lib/domain/classes/words";
import { SchoolFields, type CountryChoice } from "./school-fields";

const INITIAL: SchoolFormState = {};

export function FormError({ children }: { children?: string }) {
  return children ? (
    <div className="banner banner--error" role="alert">
      <Warning size={20} aria-hidden /> {children}
    </div>
  ) : null;
}

/** Who someone is and how they will log in: an adult's half of any sign-up. */
export function AdultFields({ errors, values, nameHint }: { errors: Record<string, string | undefined>; values: Record<string, string | undefined>; nameHint: string }) {
  return (
    <>
      <TextField id="ad-name" name="name" label="Your name" Icon={User} autoComplete="name" maxLength={LIMITS.teacherName} defaultValue={values.name} error={errors.name} hint={nameHint} />
      <TextField
        id="ad-identifier"
        name="identifier"
        label="Email or username"
        Icon={At}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={values.identifier}
        hint="You log in with this. An email is easier to remember; if you have none, make up a username."
        error={errors.identifier}
        errorLink={errors.identifier?.includes("Log in") ? { href: "/login", label: "Log in" } : undefined}
      />
      <PasswordField autoComplete="new-password" error={errors.password} meter />
    </>
  );
}

/** A new school with its first administrator's account. */
export function SchoolSignUpForm({ countries }: { countries: CountryChoice[] }) {
  const [state, action, pending] = useActionState(signUpSchool, INITIAL);
  const errors = state.errors ?? {};
  return (
    <form action={action} className="auth-form sch-signup" noValidate>
      <header className="auth-form__head">
        <h1>Sign your school up</h1>
        <p>You can start setting it up at once. We phone the school before it can invite staff or add students.</p>
      </header>
      <FormError>{errors.form}</FormError>
      <fieldset>
        <legend>The school</legend>
        <SchoolFields countries={countries} errors={errors} values={state.values ?? {}} role />
      </fieldset>
      <fieldset>
        <legend>You</legend>
        <AdultFields errors={errors} values={state.values ?? {}} nameHint="As staff and students know you: Mrs Adeyemi, Mr Bello." />
        <ConsentChecks level="adult" errors={errors} noticeName="terms" />
      </fieldset>
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Signing up…" : "Sign the school up"}
      </button>
      <p className="auth-form__switch">
        Already have an account? <Link href="/login">Log in</Link>, then add the school. Not a school? <Link href="/signup">Go back</Link>
      </p>
    </form>
  );
}

/** Another school, for an adult who is logged in. */
export function AddSchoolForm({ countries }: { countries: CountryChoice[] }) {
  const [state, action, pending] = useActionState(addSchool, INITIAL);
  const errors = state.errors ?? {};
  return (
    <form action={action} className="pv-agree__form" noValidate>
      <FormError>{errors.form}</FormError>
      <SchoolFields countries={countries} errors={errors} values={state.values ?? {}} role />
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Adding…" : "Add the school"}
      </button>
    </form>
  );
}
