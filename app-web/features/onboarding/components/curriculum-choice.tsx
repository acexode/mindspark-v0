"use client";

import { GlobeHemisphereWest, Student } from "@phosphor-icons/react";
import { CURRICULA, type Curriculum } from "@/lib/domain/student/curriculum";

const ICONS = { nigerian: Student, igcse: GlobeHemisphereWest } as const;

/** Which curriculum a secondary student follows. It is not a country: a school in Lagos may teach either. */
export function CurriculumChoice({ value, onChange, igcseReady }: { value: Curriculum; onChange: (next: Curriculum) => void; igcseReady: string | null }) {
  return (
    <fieldset className="wizard-fieldset">
      <legend className="field__label">Which curriculum does your school follow?</legend>
      <div className="wizard-cards two" role="radiogroup" aria-label="Curriculum">
        {CURRICULA.map(({ id, title, hint }) => {
          const Icon = ICONS[id];
          const on = value === id;
          return (
            <button key={id} type="button" role="radio" aria-checked={on} className={on ? "option-card is-on" : "option-card"} onClick={() => onChange(id)}>
              <Icon size={26} aria-hidden />
              <span>
                <strong>{title}</strong>
                <small>{hint}</small>
              </span>
            </button>
          );
        })}
      </div>
      {value === "igcse" && igcseReady && <p className="field__hint">{igcseReady}</p>}
    </fieldset>
  );
}
