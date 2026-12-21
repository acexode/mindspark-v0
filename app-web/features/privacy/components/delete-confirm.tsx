"use client";

import { useId, useState } from "react";
import { Eye, EyeSlash, WarningCircle } from "@phosphor-icons/react";
import type { DeleteState } from "@/features/privacy/server/actions";

/** The second step's fields: the password (accounts only) and the "I understand" box everyone ticks. */
export function DeleteConfirm({ signedIn, state }: { signedIn: boolean; state: DeleteState }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const passwordError = state.field === "password" ? state.error : undefined;
  const understandError = state.field === "understand" ? state.error : undefined;

  return (
    <>
      {signedIn && (
        <div className="field">
          <label className="field__label" htmlFor={`${id}-password`}>
            Your Mindspark password
          </label>
          <div className="input-group input-group--trailing">
            <input
              id={`${id}-password`}
              name="password"
              className={`input${passwordError ? " is-error" : ""}`}
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? `${id}-password-error` : `${id}-password-hint`}
            />
            <button type="button" className="btn btn--ghost btn--icon btn--sm input-group__trailing" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}>
              {visible ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </div>
          {passwordError ? (
            <p id={`${id}-password-error`} className="field__error" role="alert">
              <WarningCircle size={16} aria-hidden /> {passwordError}
            </p>
          ) : (
            <p id={`${id}-password-hint`} className="field__hint">
              The one you log in with. This makes sure nobody else can delete your account.
            </p>
          )}
        </div>
      )}
      <div>
        <label className="checkbox pv-understand">
          <input type="checkbox" name="understand" aria-invalid={Boolean(understandError)} aria-describedby={understandError ? `${id}-understand-error` : undefined} />
          <span>
            I understand that {signedIn ? "my account and everything in it" : "everything on this device"} will be deleted, and that this can&apos;t be undone.
          </span>
        </label>
        {understandError && (
          <p id={`${id}-understand-error`} className="field__error" role="alert">
            {understandError}
          </p>
        )}
      </div>
    </>
  );
}
