"use client";

import { useActionState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { saveDetails, type SchoolFormState } from "@/features/schools/server/school-actions";
import { SchoolFields, type CountryChoice } from "./school-fields";
import { FormError } from "./school-sign-up-form";

interface Props {
  schoolId: string;
  country: CountryChoice;
  values: Record<string, string>;
}

const INITIAL: SchoolFormState = {};

export function DetailsForm({ schoolId, country, values }: Props) {
  const [state, action, pending] = useActionState(saveDetails.bind(null, schoolId), INITIAL);
  return (
    <form action={action} className="sch-form" noValidate>
      <FormError>{state.errors?.form}</FormError>
      <SchoolFields countries={[country]} errors={state.errors ?? {}} values={state.values ?? values} />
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
