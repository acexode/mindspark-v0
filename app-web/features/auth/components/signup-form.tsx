"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { At, Buildings, ChalkboardTeacher, CheckCircle, EnvelopeSimple, GraduationCap, Notebook, User, Warning } from "@phosphor-icons/react";
import { signUp, type AuthState } from "@/features/auth/server/actions";
import { PasswordField } from "./password-field";
import { TextField } from "./text-field";
import { ConsentChecks } from "@/features/privacy/components/consent-checks";

const LEVELS = [
  { value: "secondary", title: "Secondary school student", hint: "JSS1 to SS3, WAEC, NECO and JAMB", Icon: Notebook },
  { value: "undergraduate", title: "University student", hint: "Your programme and courses", Icon: GraduationCap },
  { value: "teacher", title: "Teacher", hint: "Classes, timed tests and results", Icon: ChalkboardTeacher },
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
        <p>{level === "teacher" ? "It takes a minute. You'll make your first class next." : "It takes a minute. We'll ask about your courses next."}</p>
      </header>

      {errors.form && (
        <div className="banner banner--error" role="alert">
          <Warning size={20} aria-hidden /> {errors.form}
        </div>
      )}

      {/* The choice is sent from state: React resets a form after a failed submit, which would untick the radio while it still looks chosen. */}
      <input type="hidden" name="level" value={level} />
      <fieldset className="auth-form__levels">
        <legend className="field__label">I am a…</legend>
        <div className="auth-form__levels-grid">
          {LEVELS.map(({ value, title, hint, Icon }) => (
            <label key={value} className={level === value ? "choice-card is-on" : "choice-card"}>
              <input
                className="visually-hidden"
                type="radio"
                name="level-choice"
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

      <TextField
        id="su-name"
        name="name"
        label="Your name"
        Icon={User}
        autoComplete={level === "teacher" ? "name" : "given-name"}
        hint={level === "teacher" ? "Your students see this, so write it as they know you: Mrs Adeyemi, Mr Bello." : undefined}
        defaultValue={state.values?.name}
        error={errors.name}
      />

      {level === "teacher" && (
        <>
          <TextField
            id="su-school"
            name="school"
            label="School (optional)"
            Icon={Buildings}
            required={false}
            autoComplete="organization"
            defaultValue={state.values?.school}
            hint="Helps students see they've found the right class."
            error={errors.school}
          />
          <TextField
            id="su-identifier"
            name="identifier"
            label="Username or email"
            Icon={At}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            defaultValue={state.values?.identifier}
            hint="You log in with this. Students never see it."
            error={errors.identifier}
            errorLink={errors.identifier?.includes("Log in") ? { href: "/login", label: "Log in" } : undefined}
          />
        </>
      )}
      {level === "secondary" && (
        <TextField
          key="username"
          id="su-username"
          name="username"
          label="Choose a username"
          Icon={At}
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={state.values?.username}
          hint="You log in with this. No email needed. Letters, numbers, dots and underscores."
          error={errors.username}
        />
      )}
      {level === "undergraduate" && (
        <TextField
          key="email"
          id="su-email"
          name="email"
          type="email"
          label="Email"
          Icon={EnvelopeSimple}
          autoComplete="email"
          defaultValue={state.values?.email}
          error={errors.email}
          errorLink={errors.email?.includes("Log in") ? { href: "/login", label: "Log in" } : undefined}
        />
      )}
      {level === "" && <p className="auth-form__pending field__hint">Choose one above, and we&apos;ll ask for a username or an email.</p>}

      <PasswordField autoComplete="new-password" error={errors.password} meter />

      <ConsentChecks level={level === "secondary" || level === "undergraduate" || level === "teacher" ? level : ""} errors={errors} noticeName="terms" />

      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </button>
      <p className="auth-form__switch">
        Already have an account? <Link href="/login">Log in</Link>
      </p>
      <p className="auth-form__privacy text-xs text-muted">
        <Link href="/privacy">How Mindspark looks after your data</Link>
      </p>
    </form>
  );
}
