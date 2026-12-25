"use client";

import { useActionState } from "react";
import { chooseNewPassword, type NewPasswordState } from "@/features/auth/server/new-password";
import { PasswordField } from "./password-field";

const INITIAL: NewPasswordState = {};

export function NewPasswordForm({ signInName }: { signInName: string }) {
  const [state, action, pending] = useActionState(chooseNewPassword, INITIAL);
  return (
    <form action={action} className="pv-agree__form" noValidate>
      {/* Tells a password manager whose password this is. */}
      <input type="text" name="username" autoComplete="username" defaultValue={signInName} readOnly hidden />
      <PasswordField label="Your new password" autoComplete="new-password" error={state.error} meter />
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Saving…" : "Save and continue"}
      </button>
    </form>
  );
}
