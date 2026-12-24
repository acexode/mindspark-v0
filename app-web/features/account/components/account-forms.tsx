"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { PasswordField } from "@/features/auth/components/password-field";
import { changePassword, saveName, type AccountState } from "@/features/account/server/account-actions";
import { LIMITS } from "@/lib/domain/classes/words";

const INITIAL: AccountState = {};

function Saved({ show, children }: { show: boolean; children: string }) {
  return show ? (
    <span className="tch-saved" role="status">
      <CheckCircle size={18} weight="fill" aria-hidden /> {children}
    </span>
  ) : null;
}

/** `school`: only for a teacher whose own classes date from before schools. */
export function NameForm({ name, school }: { name: string; school?: string }) {
  const [state, action, pending] = useActionState(saveName, INITIAL);
  const [draft, setDraft] = useState({ name, school: school ?? "" });
  const fields = [
    { id: "name", label: "Your name", max: LIMITS.teacherName, hint: "Students, colleagues and your children see this.", complete: "name" },
    ...(school === undefined ? [] : [{ id: "school", label: "School (optional)", max: LIMITS.school, hint: "Printed at the top of your own classes' results.", complete: "organization" } as const]),
  ] as const;
  return (
    <form action={action} className="acc-form" noValidate>
      {fields.map(({ id, label, max, hint, complete }) => {
        const error = state.field === id ? state.error : undefined;
        return (
          <div className="field" key={id}>
            <label className="field__label" htmlFor={`acc-${id}`}>
              {label}
            </label>
            <input id={`acc-${id}`} name={id} className={error ? "input is-error" : "input"} value={draft[id]} onChange={(e) => setDraft({ ...draft, [id]: e.target.value })} maxLength={max} autoComplete={complete} aria-invalid={error ? true : undefined} aria-describedby={`acc-${id}-note`} />
            <p id={`acc-${id}-note`} className={error ? "field__error" : "field__hint"} role={error ? "alert" : undefined}>
              {error ?? hint}
            </p>
          </div>
        );
      })}
      {state.error && !state.field && <p className="field__error" role="alert">{state.error}</p>}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--secondary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        <Saved show={Boolean(state.saved) && !pending}>Saved</Saved>
      </div>
    </form>
  );
}

export function PasswordForm({ signInName }: { signInName: string }) {
  const [state, action, pending] = useActionState(changePassword, INITIAL);
  const [open, setOpen] = useState(false);
  const current = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (state.saved) setOpen(false);
  }, [state]);
  useEffect(() => {
    if (open) current.current?.focus();
  }, [open]);
  if (!open) {
    return (
      <div className="tch-form__actions">
        <Saved show={Boolean(state.saved)}>Password changed</Saved>
        <button type="button" className="btn btn--secondary" onClick={() => setOpen(true)}>
          Change password
        </button>
      </div>
    );
  }
  const wrong = state.field === "current" ? state.error : undefined;
  return (
    <form action={action} className="acc-form" noValidate>
      <input type="text" name="username" autoComplete="username" defaultValue={signInName} readOnly hidden />
      <div className="field">
        <label className="field__label" htmlFor="acc-current">
          The password you have now
        </label>
        <input ref={current} id="acc-current" name="current" type="password" autoComplete="current-password" className={wrong ? "input is-error" : "input"} aria-invalid={wrong ? true : undefined} aria-describedby={wrong ? "acc-current-error" : undefined} />
        {wrong && <p id="acc-current-error" className="field__error" role="alert">{wrong}</p>}
      </div>
      <PasswordField label="Your new password" autoComplete="new-password" error={state.field === "password" ? state.error : undefined} meter />
      {state.error && !state.field && <p className="field__error" role="alert">{state.error}</p>}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? "Changing…" : "Change password"}
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
