"use client";

import Link from "next/link";
import { useActionState } from "react";
import { ConsentChecks } from "@/features/privacy/components/consent-checks";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { joinAsMe, joinAsNew } from "@/features/schools/server/join-actions";
import type { SchoolFormState } from "@/features/schools/server/school-actions";
import { AdultFields, FormError } from "./school-sign-up-form";

const INITIAL: SchoolFormState = {};

/** Someone new to Mindspark: an account and the school in one go. */
export function JoinAsNew({ code, name, school }: { code: string; name: string; school: string }) {
  const [state, action, pending] = useActionState(joinAsNew.bind(null, code), INITIAL);
  const errors = state.errors ?? {};
  return (
    <form action={action} className="pv-agree__form" noValidate>
      <FormError>{errors.form}</FormError>
      <AdultFields errors={errors} values={{ name, ...state.values }} nameHint="Students and colleagues see it. Change it if it isn't right." />
      <ConsentChecks level="adult" errors={errors} noticeName="terms" />
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "One moment…" : `Create my account and join ${school}`}
      </button>
      <p className="auth-form__switch">
        Already have a Mindspark account? <Link href={`/join/staff/${code}?to=login`} prefetch={false}>Log in</Link> and join with it.
      </p>
    </form>
  );
}

/** Someone who is logged in already. */
export function JoinAsMe({ code, name }: { code: string; name: string }) {
  const { pending, error, run } = useAction();
  return (
    <div className="pv-agree__form">
      <FormError>{error ?? undefined}</FormError>
      <button type="button" className="btn btn--primary btn--lg btn--block" disabled={pending} onClick={() => run(() => joinAsMe(code))}>
        {pending ? "Joining…" : `Join as ${name}`}
      </button>
    </div>
  );
}
