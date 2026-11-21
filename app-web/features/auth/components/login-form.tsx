"use client";

import Link from "next/link";
import { useActionState } from "react";
import { EnvelopeSimple, Warning } from "@phosphor-icons/react";
import { logIn, type AuthState } from "@/features/auth/server/actions";
import { PasswordField } from "./password-field";

const INITIAL: AuthState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(logIn, INITIAL);

  return (
    <form action={action} className="auth-form" noValidate>
      <header className="auth-form__head">
        <h1>Welcome back</h1>
        <p>Log in to pick up where you left off.</p>
      </header>

      {state.errors?.form && (
        <div className="banner banner--error" role="alert">
          <Warning size={20} aria-hidden /> {state.errors.form}
        </div>
      )}

      <div className="field">
        <label className="field__label" htmlFor="li-email">
          Email
        </label>
        <div className="input-group">
          <EnvelopeSimple size={18} className="icon" aria-hidden />
          <input
            id="li-email"
            name="email"
            type="email"
            className={state.errors?.form ? "input is-error" : "input"}
            autoComplete="email"
            defaultValue={state.values?.email}
            required
          />
        </div>
      </div>

      <PasswordField autoComplete="current-password" error={undefined} />
      <p className="field__hint">Forgot your password? Ask whoever set up Mindspark on this laptop to reset your account.</p>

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
    </form>
  );
}
