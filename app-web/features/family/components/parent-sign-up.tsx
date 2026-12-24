"use client";

import Link from "next/link";
import { useActionState } from "react";
import { At, User, Warning } from "@phosphor-icons/react";
import { PasswordField } from "@/features/auth/components/password-field";
import { TextField } from "@/features/auth/components/text-field";
import { parentSignUp, type ParentSignUpState } from "@/features/family/server/sign-up";
import { ConsentChecks } from "@/features/privacy/components/consent-checks";

const INITIAL: ParentSignUpState = {};

export function ParentSignUp({ hasCode }: { hasCode: boolean }) {
  const [state, action, pending] = useActionState(parentSignUp, INITIAL);
  const errors = state.errors ?? {};
  return (
    <form action={action} className="auth-form" noValidate>
      <header className="auth-form__head">
        <h1>Create a parent account</h1>
        <p>{hasCode ? "It takes a minute. Then you'll see whose parent your code makes you." : "It takes a minute. You'll add your child next."}</p>
      </header>
      {errors.form && (
        <div className="banner banner--error" role="alert">
          <Warning size={20} aria-hidden /> {errors.form}
        </div>
      )}
      <TextField id="ps-name" name="name" label="Your name" Icon={User} autoComplete="name" hint="Your child sees this, so write it as they know you: Mrs Bello, or Mum." defaultValue={state.values?.name} error={errors.name} />
      <TextField
        id="ps-identifier"
        name="identifier"
        label="Email or username"
        Icon={At}
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={state.values?.identifier}
        hint="You log in with this. No email? Make up a username with letters and numbers."
        error={errors.identifier}
        errorLink={errors.identifier?.includes("Log in") ? { href: "/login", label: "Log in" } : undefined}
      />
      <PasswordField autoComplete="new-password" error={errors.password} meter />
      <ConsentChecks level="adult" errors={errors} noticeName="terms" />
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="auth-form__switch">
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </form>
  );
}
