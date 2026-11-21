"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { CheckCircle, EnvelopeSimple, GraduationCap, Notebook, User } from "@phosphor-icons/react";
import { signUp, type AuthState } from "@/features/auth/server/actions";
import { PasswordField } from "./password-field";

const LEVELS = [
  { value: "secondary", title: "Secondary school student", hint: "JSS1 to SS3, WAEC, NECO and JAMB", Icon: Notebook },
  { value: "undergraduate", title: "University student", hint: "Your programme and courses", Icon: GraduationCap },
] as const;

const INITIAL: AuthState = {};

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUp, INITIAL);
  const [level, setLevel] = useState<string>(state.values?.level ?? "");
  const errors = state.errors ?? {};

  return (
    <form action={action} className="auth-form" noValidate>
      <header className="auth-form__head">
        <h1>Create your account</h1>
        <p>It takes a minute. We&apos;ll ask about your courses next.</p>
      </header>

      <div className="auth-form__row">
        <div className="field">
          <label className="field__label" htmlFor="su-name">
            Your name
          </label>
          <div className="input-group">
            <User size={18} className="icon" aria-hidden />
            <input
              id="su-name"
              name="name"
              className={errors.name ? "input is-error" : "input"}
              autoComplete="given-name"
              defaultValue={state.values?.name}
              required
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? "su-name-error" : undefined}
            />
          </div>
          {errors.name && (
            <p className="field__error" id="su-name-error" role="alert">
              {errors.name}
            </p>
          )}
        </div>
        <div className="field">
          <label className="field__label" htmlFor="su-email">
            Email
          </label>
          <div className="input-group">
            <EnvelopeSimple size={18} className="icon" aria-hidden />
            <input
              id="su-email"
              name="email"
              type="email"
              className={errors.email ? "input is-error" : "input"}
              autoComplete="email"
              defaultValue={state.values?.email}
              required
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "su-email-error" : undefined}
            />
          </div>
          {errors.email && (
            <p className="field__error" id="su-email-error" role="alert">
              {errors.email} {errors.email.includes("Log in") && <Link href="/login">Log in</Link>}
            </p>
          )}
        </div>
      </div>

      <PasswordField autoComplete="new-password" error={errors.password} meter />

      <fieldset className="auth-form__levels">
        <legend className="field__label">I am a…</legend>
        <div className="auth-form__levels-grid">
          {LEVELS.map(({ value, title, hint, Icon }) => (
            <label key={value} className={level === value ? "choice-card is-on" : "choice-card"}>
              <input
                className="visually-hidden"
                type="radio"
                name="level"
                value={value}
                checked={level === value}
                onChange={() => setLevel(value)}
              />
              <Icon size={24} aria-hidden />
              <span>
                <strong>{title}</strong>
                <small>{hint}</small>
              </span>
              <span className="choice-card__tick" aria-hidden>
                {level === value && <CheckCircle size={22} weight="fill" />}
              </span>
            </label>
          ))}
        </div>
        {errors.level && (
          <p className="field__error" role="alert">
            {errors.level}
          </p>
        )}
      </fieldset>

      <div>
        <label className="checkbox">
          <input type="checkbox" name="terms" />
          <span>I agree to use Mindspark for my own learning, and to keep my password to myself.</span>
        </label>
        {errors.terms && (
          <p className="field__error" role="alert">
            {errors.terms}
          </p>
        )}
      </div>

      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="auth-form__switch">
        Already have an account? <Link href="/login">Log in</Link>
      </p>
    </form>
  );
}
