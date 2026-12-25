"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { At, EnvelopeSimple, Warning } from "@phosphor-icons/react";
import { logIn, type AuthState } from "@/features/auth/server/actions";
import type { SignInKind } from "@/lib/domain/auth/validation";
import { PasswordField } from "./password-field";
import { TextField } from "./text-field";

const INITIAL: AuthState = {};

const METHODS: { value: SignInKind; label: string }[] = [
  { value: "username", label: "Username" },
  { value: "email", label: "Email" },
];

/** Secondary students log in with a username, university students with an email. Either is accepted in the field. */
export function LoginForm({ schools = false }: { schools?: boolean }) {
  const [state, action, pending] = useActionState(logIn, INITIAL);
  const [method, setMethod] = useState<SignInKind>(state.values?.method ?? "username");
  const failed = Boolean(state.errors?.form);

  return (
    <form action={action} className="auth-form" noValidate>
      <header className="auth-form__head">
        <h1>Welcome back</h1>
        <p>Log in to pick up where you left off.</p>
      </header>

      {failed && (
        <div className="banner banner--error" role="alert" id="li-error">
          <Warning size={20} aria-hidden /> {state.errors?.form}
        </div>
      )}

      <fieldset className="auth-method">
        <legend className="visually-hidden">Log in with</legend>
        {METHODS.map(({ value, label }) => (
          <label key={value} className={method === value ? "auth-method__opt is-on" : "auth-method__opt"}>
            <input
              className="visually-hidden"
              type="radio"
              name="method"
              value={value}
              checked={method === value}
              onChange={() => setMethod(value)}
            />
            {label}
          </label>
        ))}
      </fieldset>

      {method === "username" ? (
        <TextField
          key="username"
          id="li-username"
          name="identifier"
          label="Username"
          Icon={At}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.values?.identifier}
          aria-invalid={failed || undefined}
          aria-describedby={failed ? "li-error" : undefined}
        />
      ) : (
        <TextField
          key="email"
          id="li-email"
          name="identifier"
          type="email"
          label="Email"
          Icon={EnvelopeSimple}
          autoComplete="email"
          defaultValue={state.values?.identifier}
          aria-invalid={failed || undefined}
          aria-describedby={failed ? "li-error" : undefined}
        />
      )}

      <PasswordField autoComplete="current-password" error={undefined} />
      <p className="field__hint auth-form__recovery">
        {schools
          ? "Forgot your password? If your school made your account, ask your class teacher or your school’s office for a new one. A parent who is linked to you can help too."
          : method === "username"
            ? "Forgot your password? Ask your teacher or the person who set up your account."
            : "Forgot your password? Ask the person who set up Mindspark for you to reset it."}
      </p>

      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </button>

      <p className="auth-form__switch">
        New here? <Link href="/signup">Create an account</Link>
      </p>
      <div className="auth-form__guest">
        <span>or</span>
        <Link className="btn btn--secondary btn--block" href="/onboarding?guest=1">
          Continue as guest on this laptop
        </Link>
        <p className="field__hint">Your progress stays on this laptop only, and you can create an account later.</p>
      </div>
      <p className="auth-form__privacy text-xs text-muted">
        <Link href="/privacy">How Mindspark looks after your data</Link>
      </p>
    </form>
  );
}
