"use client";

import { useActionState, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { saveCalendar, type CalendarState } from "@/features/schools/server/school-actions";
import type { SchoolCalendar } from "@/lib/domain/schools/types";
import { Choice } from "./school-fields";

interface Props {
  schoolId: string;
  calendar: SchoolCalendar | null;
  /** What the country calls a school year, and its terms in order. */
  yearLabel: string;
  terms: string[];
  years: { years: string[]; now: string };
  /** Part of the set-up: saving goes on to the next step. */
  setup?: boolean;
}

const INITIAL: CalendarState = {};

export function CalendarForm({ schoolId, calendar, yearLabel, terms, years, setup }: Props) {
  const [state, action, pending] = useActionState(saveCalendar.bind(null, schoolId), INITIAL);
  const [draft, setDraft] = useState({ year: calendar?.year ?? years.now, term: calendar ? String(calendar.term) : "", startsOn: calendar?.startsOn ?? "", endsOn: calendar?.endsOn ?? "" });
  const errors = state.errors ?? {};
  const set = (key: keyof typeof draft) => (value: string) => setDraft((d) => ({ ...d, [key]: value }));
  const offered = years.years.includes(draft.year) ? years.years : [draft.year, ...years.years];
  const day = (name: "startsOn" | "endsOn", label: string) => (
    <div className="field">
      <label className="field__label" htmlFor={`cal-${name}`}>
        {label}
      </label>
      <input id={`cal-${name}`} name={name} type="date" className={errors[name] ? "input is-error" : "input"} value={draft[name]} onChange={(e) => set(name)(e.target.value)} aria-invalid={errors[name] ? true : undefined} aria-describedby={errors[name] ? `cal-${name}-error` : undefined} />
      {errors[name] && <p id={`cal-${name}-error`} className="field__error" role="alert">{errors[name]}</p>}
    </div>
  );
  return (
    <form action={action} className="sch-form" noValidate>
      {setup && <input type="hidden" name="setup" value="1" />}
      <div className="sch-form__pair">
        <Choice id="cal-year" name="year" label={yearLabel} value={draft.year} options={offered.map((y) => [y, y])} error={errors.year} onChange={set("year")} />
        <Choice id="cal-term" name="term" label="Term" value={draft.term} empty="Choose" options={terms.map((t, i) => [String(i), t])} error={errors.term} onChange={set("term")} />
        {day("startsOn", "First day")}
        {day("endsOn", "Last day")}
      </div>
      {errors.form && <p className="field__error" role="alert">{errors.form}</p>}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? "Saving…" : setup ? "Save and go on" : "Save the dates"}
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
