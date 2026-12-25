"use client";

import { useState } from "react";
import { Buildings, IdentificationBadge, MapPin, Phone } from "@phosphor-icons/react";
import { TextField } from "@/features/auth/components/text-field";
import { LIMITS } from "@/lib/domain/classes/words";
import { MAX_ROLE, MAX_TOWN } from "@/lib/domain/schools/form";

/** What a form needs to know about a country (content/countries). */
export interface CountryChoice {
  code: string;
  name: string;
  regionLabel: string;
  regions: string[];
  phoneExample: string;
}

interface Props {
  countries: CountryChoice[];
  errors: Record<string, string | undefined>;
  values: Record<string, string | undefined>;
  /** Asked only when signing up. */
  role?: boolean;
  /** Under the phone number; by default why we ask, when signing up. */
  phoneHint?: string;
}

/** The school's own details: at sign-up, when adding another, and in its settings. */
export function SchoolFields({ countries, errors, values, role, phoneHint }: Props) {
  // Held here because React empties a list back to its first choice after a form is sent.
  const [code, setCode] = useState(values.country || countries[0]!.code);
  const [region, setRegion] = useState(values.region ?? "");
  const country = countries.find((c) => c.code === code) ?? countries[0]!;
  return (
    <>
      <TextField id="sch-name" name="school" label="Name of the school" Icon={Buildings} autoComplete="organization" maxLength={LIMITS.school} defaultValue={values.school} error={errors.school} />
      {countries.length > 1 ? (
        <Choice id="sch-country" name="country" label="Country" value={code} error={errors.country} options={countries.map((c) => [c.code, c.name])} onChange={(next) => (setCode(next), setRegion(""))} />
      ) : (
        <input type="hidden" name="country" value={code} />
      )}
      <div className="auth-form__row">
        <Choice id="sch-region" name="region" label={country.regionLabel} value={region} error={errors.region} empty="Choose" options={country.regions.map((r) => [r, r])} onChange={setRegion} />
        <TextField id="sch-town" name="town" label="Town" Icon={MapPin} autoComplete="address-level2" maxLength={MAX_TOWN} defaultValue={values.town} error={errors.town} />
      </div>
      <TextField id="sch-phone" name="phone" type="tel" label="School's phone number" Icon={Phone} autoComplete="tel" maxLength={30} defaultValue={values.phone} error={errors.phone} hint={phoneHint ?? (role ? `We call it to check the school is real. For example, ${country.phoneExample}` : undefined)} />
      {role && <TextField id="sch-role" name="role" label="Your job at the school" Icon={IdentificationBadge} autoComplete="organization-title" maxLength={MAX_ROLE} defaultValue={values.role} error={errors.role} hint="For example, Principal or Head of ICT." />}
    </>
  );
}

interface ChoiceProps {
  id: string;
  name: string;
  label: string;
  value: string;
  options: Array<[value: string, label: string]>;
  /** The first line when nothing is chosen. */
  empty?: string;
  error?: string;
  onChange: (value: string) => void;
}

export function Choice({ id, name, label, value, options, empty, error, onChange }: ChoiceProps) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
      </label>
      <select id={id} name={name} className={error ? "select is-error" : "select"} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
        {empty && <option value="">{empty}</option>}
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      {error && (
        <p className="field__error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
