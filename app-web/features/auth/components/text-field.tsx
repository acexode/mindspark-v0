import Link from "next/link";
import type { Icon as PhosphorIcon } from "@phosphor-icons/react";
import type { InputHTMLAttributes } from "react";

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name" | "className"> {
  id: string;
  name: string;
  label: string;
  Icon: PhosphorIcon;
  hint?: string;
  error?: string;
  /** A link after the error, e.g. "Log in" when an email already has an account. */
  errorLink?: { href: string; label: string };
}

/** A labelled input with a leading icon, a hint and an error, wired for screen readers. */
export function TextField({ id, name, label, Icon, hint, error, errorLink, ...input }: TextFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <div className="input-group">
        <Icon size={18} className="icon" aria-hidden />
        <input
          id={id}
          name={name}
          className={error ? "input is-error" : "input"}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...input}
        />
      </div>
      {hint && !error && (
        <p className="field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
      {error && (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error} {errorLink && <Link href={errorLink.href}>{errorLink.label}</Link>}
        </p>
      )}
    </div>
  );
}
