"use client";

import { useActionState } from "react";
import { Warning } from "@phosphor-icons/react";
import { PasswordField } from "@/features/auth/components/password-field";
import { deleteChildAccount, type DeleteChildState } from "@/features/family/server/parent-actions";

const INITIAL: DeleteChildState = {};

export function DeleteChildForm({ childId, name }: { childId: string; name: string }) {
  const [state, action, pending] = useActionState(deleteChildAccount, INITIAL);
  const understand = state.field === "understand" ? state.error : undefined;
  return (
    <form action={action} className="fam-form" noValidate>
      <input type="hidden" name="child" value={childId} />
      {state.error && !state.field && (
        <p className="banner banner--error" role="alert">
          <Warning size={20} aria-hidden /> {state.error}
        </p>
      )}
      <PasswordField label="Your own password" autoComplete="current-password" error={state.field === "password" ? state.error : undefined} />
      <div>
        <label className="checkbox">
          <input type="checkbox" name="understand" aria-invalid={Boolean(understand)} aria-describedby={understand ? "understand-error" : undefined} />
          <span>I understand that {name}&apos;s account and everything in it will be deleted for good.</span>
        </label>
        {understand && (
          <p id="understand-error" className="field__error fam-tick__error" role="alert">
            {understand}
          </p>
        )}
      </div>
      <button type="submit" className="btn btn--danger" disabled={pending}>
        {pending ? "Deleting…" : `Delete ${name}'s account`}
      </button>
    </form>
  );
}
