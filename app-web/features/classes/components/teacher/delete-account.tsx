"use client";

import Link from "next/link";
import { useActionState } from "react";
import { WarningCircle } from "@phosphor-icons/react";
import { DeleteConfirm } from "@/features/privacy/components/delete-confirm";
import { deleteMyAccount, type DeleteState } from "@/features/privacy/server/actions";

const INITIAL: DeleteState = {};

export function DeleteTeacherAccount() {
  const [state, action, pending] = useActionState(deleteMyAccount, INITIAL);
  return (
    <form action={action} className="tch-form" noValidate>
      <DeleteConfirm signedIn state={state} />
      {state.error && !state.field && (
        <p className="banner banner--error" role="alert">
          <WarningCircle size={18} aria-hidden /> {state.error}
        </p>
      )}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--danger" disabled={pending}>
          {pending ? "Deleting…" : "Delete my account"}
        </button>
        <Link href="/teach/account" className="btn btn--secondary">
          Keep my account
        </Link>
      </div>
    </form>
  );
}
