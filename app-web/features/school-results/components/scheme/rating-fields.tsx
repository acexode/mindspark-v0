"use client";

import { useId } from "react";
import { LIMITS, ratingSections, type SchemeErrors } from "@/lib/domain/school-results/scheme";
import { RATING_MAX, type ResultScheme } from "@/lib/domain/school-results/types";
import { Add, Remove } from "./line-buttons";

interface Props {
  draft: ResultScheme;
  errors: SchemeErrors;
  newKey: () => string;
  onChange: (patch: Partial<ResultScheme>) => void;
}

/** What the class teacher rates: one list, or a few under headings of the school's own ("Behaviour", "Skills"). */
export function RatingFields({ draft: { ratings, ratingGroups = [] }, errors, newKey, onChange }: Props) {
  const id = useId();
  const wrong = (key: string) => (errors[key] ? { "aria-invalid": true as const, "aria-describedby": `${id}${key}` } : {});
  const say = (key: string) =>
    errors[key] ? (
      <p className="field__error" id={`${id}${key}`} role="alert">
        {errors[key]}
      </p>
    ) : null;
  const sections = ratingGroups.length > 0 ? ratingSections(ratings, ratingGroups) : [{ key: "", name: null, ratings }];
  /** The first heading takes what is already there, and a second is ready to be named. */
  const addHeading = () => {
    if (ratingGroups.length > 0) return onChange({ ratingGroups: [...ratingGroups, { key: newKey(), name: "" }] });
    const [first, second] = [newKey(), newKey()];
    onChange({ ratings: ratings.map((r) => ({ ...r, group: first })), ratingGroups: [{ key: first, name: "Conduct" }, { key: second, name: "" }] });
  };
  /** The last heading to go leaves its ratings as a plain list. */
  const removeHeading = (key: string) => {
    const left = ratingGroups.filter((g) => g.key !== key);
    onChange(left.length === 0 ? { ratings: ratings.map(({ key: k, name }) => ({ key: k, name })), ratingGroups: undefined } : { ratings: ratings.filter((r) => r.group !== key), ratingGroups: left });
  };
  return (
    <div className="res-scheme__row" role="group" aria-labelledby={`${id}t`}>
      <h3 id={`${id}t`}>
        What the class teacher rates
        <span>From 1 to {RATING_MAX}. Leave it empty to rate nothing</span>
      </h3>
      <div className="res-lines">
        {sections.map((section, g) => (
          <div key={section.key} className="res-heading" role={section.name === null ? undefined : "group"} aria-label={section.name === null ? undefined : section.name || `Heading ${g + 1}`}>
            {section.name !== null && (
              <div>
                <div className="res-lines__one res-lines__one--rate">
                  <input className="input" data-heading aria-label={`Heading ${g + 1}`} placeholder="A heading, such as Skills" value={section.name} maxLength={LIMITS.group} onChange={(e) => onChange({ ratingGroups: ratingGroups.map((x) => (x.key === section.key ? { ...x, name: e.target.value } : x)) })} {...wrong(`ratingGroups.${g}`)} />
                  <Remove label={ratingGroups.length === 1 ? `Remove the heading ${section.name}` : `Remove ${section.name || `heading ${g + 1}`} and what is under it`} onClick={() => removeHeading(section.key)} />
                </div>
                {say(`ratingGroups.${g}`)}
              </div>
            )}
            <div className="res-ratings">
              {section.ratings.map((r) => {
                const i = ratings.indexOf(r);
                return (
                  <div key={r.key}>
                    <div className="res-lines__one res-lines__one--rate">
                      <input className="input" aria-label={`Rating ${i + 1}`} value={r.name} maxLength={LIMITS.rating} onChange={(e) => onChange({ ratings: ratings.map((x) => (x === r ? { ...x, name: e.target.value } : x)) })} {...wrong(`ratings.${i}`)} />
                      <Remove label={`Remove ${r.name || `rating ${i + 1}`}`} onClick={() => onChange({ ratings: ratings.filter((x) => x !== r) })} />
                    </div>
                    {say(`ratings.${i}`)}
                  </div>
                );
              })}
            </div>
            <Add off={ratings.length >= LIMITS.ratings} onClick={() => onChange({ ratings: [...ratings, { key: newKey(), name: "", ...(section.key ? { group: section.key } : {}) }] })}>
              Add a rating
            </Add>
          </div>
        ))}
        <div className="res-lines__end">
          <Add off={ratingGroups.length >= LIMITS.groups} onClick={addHeading}>
            {ratingGroups.length > 0 ? "Add a heading" : "Put them under headings"}
          </Add>
        </div>
        {say("ratings")}
      </div>
    </div>
  );
}
