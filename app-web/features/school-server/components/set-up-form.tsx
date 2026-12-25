"use client";

import { useActionState } from "react";
import { ConsentChecks } from "@/features/privacy/components/consent-checks";
import { SchoolFields, type CountryChoice } from "@/features/schools/components/school-fields";
import { AdultFields, FormError } from "@/features/schools/components/school-sign-up-form";
import type { SchoolFormState } from "@/features/schools/server/school-actions";
import { setUpServer } from "@/features/school-server/server/actions";

const INITIAL: SchoolFormState = {};

export function SetUpForm({ countries }: { countries: CountryChoice[] }) {
  const [state, action, pending] = useActionState(setUpServer, INITIAL);
  const errors = state.errors ?? {};
  return (
    <form action={action} className="auth-form sch-signup" noValidate>
      <header className="auth-form__head">
        <h1>Set up your school</h1>
        <p>This computer will serve Mindspark to the whole school. Say which school it is, and make your own account as its administrator.</p>
      </header>
      <FormError>{errors.form}</FormError>
      <fieldset>
        <legend>The school</legend>
        <SchoolFields countries={countries} errors={errors} values={state.values ?? {}} role phoneHint="Shown to staff and parents, and on report sheets if you choose." />
      </fieldset>
      <fieldset>
        <legend>You</legend>
        <AdultFields errors={errors} values={state.values ?? {}} nameHint="As staff and students know you: Mrs Adeyemi, Mr Bello." />
        <ConsentChecks level="adult" errors={errors} noticeName="terms" />
      </fieldset>
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Setting up…" : "Set up the school"}
      </button>
      <p className="auth-form__switch">Moving from another computer? Don&apos;t fill this in. Close this page and use &quot;Put back a safety copy&quot; in the Start menu.</p>
    </form>
  );
}
