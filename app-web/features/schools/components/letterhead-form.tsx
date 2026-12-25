"use client";

import { useActionState, useId } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { saveLetterhead, type SchoolFormState } from "@/features/schools/server/school-actions";
import type { SchoolLetterhead } from "@/lib/domain/school-results/types";
import { LETTERHEAD_LIMITS } from "@/lib/domain/schools/letterhead";
import { FormError } from "./school-sign-up-form";

const INITIAL: SchoolFormState = {};
const FIELDS = [
  { name: "motto", label: "Motto", type: "text" },
  { name: "address", label: "Address", type: "text" },
  { name: "email", label: "Email address", type: "email" },
] as const;

/** What report sheets say under the school's name. Nothing here has to be filled in. */
export function LetterheadForm({ schoolId, phone, letterhead }: { schoolId: string; phone: string; letterhead: SchoolLetterhead }) {
  const [state, action, pending] = useActionState(saveLetterhead.bind(null, schoolId), INITIAL);
  const id = useId();
  const errors = state.errors ?? {};
  const showsPhone = state.values ? state.values.showPhone === "on" : Boolean(letterhead.phone);
  return (
    <form action={action} className="sch-form" noValidate>
      <FormError>{errors.form}</FormError>
      {FIELDS.map((f) => (
        <div className="field" key={f.name}>
          <label className="field__label" htmlFor={`${id}${f.name}`}>
            {f.label}
          </label>
          <input id={`${id}${f.name}`} name={f.name} type={f.type} className={errors[f.name] ? "input is-error" : "input"} maxLength={LETTERHEAD_LIMITS[f.name]} defaultValue={state.values?.[f.name] ?? letterhead[f.name] ?? ""} aria-invalid={errors[f.name] ? true : undefined} aria-describedby={errors[f.name] ? `${id}${f.name}e` : undefined} />
          {errors[f.name] && (
            <p className="field__error" id={`${id}${f.name}e`} role="alert">
              {errors[f.name]}
            </p>
          )}
        </div>
      ))}
      <label className="checkbox">
        <input type="checkbox" name="showPhone" key={String(showsPhone)} defaultChecked={showsPhone} />
        <span>Print the phone number, {phone}</span>
      </label>
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        {state.saved && !pending && (
          <span className="tch-saved" role="status">
            <CheckCircle size={18} weight="fill" aria-hidden /> Saved
          </span>
        )}
      </div>
    </form>
  );
}
