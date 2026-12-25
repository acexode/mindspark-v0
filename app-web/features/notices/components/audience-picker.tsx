"use client";

import { WHO_CHOICES } from "@/lib/domain/notices/audience";
import type { NoticeDraft } from "@/lib/server/notices/send";

export interface ClassPick {
  id: string;
  name: string;
}
interface Props {
  draft: NoticeDraft;
  classes: ClassPick[];
  error?: string;
  onChange: (patch: Partial<NoticeDraft>) => void;
}

/** Who it is for: which people, then the whole school or some of its classes. */
export function AudiencePicker({ draft, classes, error, onChange }: Props) {
  const toggle = (id: string) => onChange({ classIds: draft.classIds.includes(id) ? draft.classIds.filter((c) => c !== id) : [...draft.classIds, id] });
  return (
    <>
      <fieldset className="tch-form__set">
        <legend className="field__label">Who is it for?</legend>
        <div className="ntc-who">
          {WHO_CHOICES.map((c) => (
            <label key={c.who}>
              <input type="radio" name="who" checked={draft.who === c.who} onChange={() => onChange({ who: c.who })} />
              <span>
                <b>{c.label}</b>
                {c.hint}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {draft.who !== "staff" && classes.length > 0 && (
        <fieldset className="tch-form__set" aria-describedby={error ? "ntc-classes-error" : undefined}>
          <legend className="field__label">Which classes?</legend>
          <div className="tch-picks">
            {[true, false].map((whole) => (
              <label key={String(whole)} className="tch-pick">
                <input type="radio" name="whole" checked={draft.whole === whole} onChange={() => onChange({ whole })} />
                <span>{whole ? "The whole school" : "Only some"}</span>
              </label>
            ))}
          </div>
          {!draft.whole && (
            <div className="tch-picks" role="group" aria-label="Classes">
              {classes.map((c) => (
                <label key={c.id} className="tch-pick">
                  <input type="checkbox" checked={draft.classIds.includes(c.id)} onChange={() => toggle(c.id)} />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          )}
          {error && (
            <p className="field__error" id="ntc-classes-error" role="alert">
              {error}
            </p>
          )}
        </fieldset>
      )}
    </>
  );
}
