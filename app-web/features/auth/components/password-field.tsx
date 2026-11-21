"use client";

import { useId, useState } from "react";
import { Eye, EyeSlash, Lock } from "@phosphor-icons/react";
import { passwordStrength, strengthLabel } from "@/lib/domain/auth/validation";

interface PasswordFieldProps {
  label?: string;
  autoComplete: "new-password" | "current-password";
  error?: string;
  /** Shows the strength meter and the length hint (sign-up only). */
  meter?: boolean;
}

export function PasswordField({ label = "Password", autoComplete, error, meter = false }: PasswordFieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState("");
  const strength = passwordStrength(value);

  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="input-group input-group--trailing">
        <Lock size={18} className="icon" aria-hidden />
        <input
          id={id}
          name="password"
          className={error ? "input is-error" : "input"}
          style={{ paddingLeft: 40 }}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : meter ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          className="btn btn--ghost btn--icon btn--sm input-group__trailing"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
        >
          {visible ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
      {meter && (
        <>
          <div className="strength-meter" aria-hidden>
            {[1, 2, 3, 4].map((segment) => (
              <span key={segment} className={segment <= strength ? "strength-meter__seg is-on" : "strength-meter__seg"} />
            ))}
          </div>
          <p className="field__hint" id={`${id}-hint`}>
            At least 8 characters.{strength > 0 && ` Strength: ${strengthLabel(strength)}.`}
          </p>
        </>
      )}
      {error && (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
