"use client";

import { useId } from "react";
import { Plus, X } from "@phosphor-icons/react";
import { LIMITS, type SchemeErrors } from "@/lib/domain/school-results/scheme";
import { RATING_MAX, type ResultScheme } from "@/lib/domain/school-results/types";

interface Props {
  draft: ResultScheme;
  levels: Array<{ id: string; name: string }>;
  /** Levels another group already has. */
  taken: string[];
  errors: SchemeErrors;
  only: boolean;
  newKey: () => string;
  onChange: (next: ResultScheme) => void;
  onRemove: () => void;
}
const digits = (text: string) => (text.replace(/\D/g, "") === "" ? NaN : Number(text.replace(/\D/g, "").slice(0, 3)));
const shown = (n: number) => (Number.isFinite(n) ? String(n) : "");

/** One group of classes: what the mark is made of, the grades, and what else goes on the report card. */
export function SchemeFields({ draft, levels, taken, errors, only, newKey, onChange, onRemove }: Props) {
  const id = useId();
  const set = (patch: Partial<ResultScheme>) => onChange({ ...draft, ...patch });
  const sum = draft.parts.reduce((n, p) => n + (Number.isFinite(p.max) ? p.max : 0), 0);
  const wrong = (key: string) => (errors[key] ? { "aria-invalid": true as const, "aria-describedby": `${id}${key}` } : {});
  const Say = ({ of }: { of: string }) =>
    errors[of] ? (
      <p className="field__error" id={`${id}${of}`} role="alert">
        {errors[of]}
      </p>
    ) : null;
  const partAt = (i: number, patch: object) => set({ parts: draft.parts.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const bandAt = (i: number, patch: object) => set({ bands: draft.bands.map((b, j) => (j === i ? { ...b, ...patch } : b)) });
  return (
    <fieldset className="sch-panel res-scheme">
      <legend className="visually-hidden">{draft.name || "New group"}</legend>
      <div className="res-scheme__head">
        <div className="field">
          <label className="field__label" htmlFor={`${id}n`}>
            Group
          </label>
          <input id={`${id}n`} className="input" value={draft.name} placeholder="For example, Senior classes" maxLength={LIMITS.name} onChange={(e) => set({ name: e.target.value })} {...wrong("name")} />
          {Say({ of: "name" })}
        </div>
        {!only && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={onRemove}>
            Remove this group
          </button>
        )}
      </div>
      <div className="res-scheme__row" role="group" aria-labelledby={`${id}lt`}>
        <h3 id={`${id}lt`}>Classes</h3>
        <div>
          <div className="res-levels">
            {levels.map((l) => {
              const on = draft.levels.includes(l.id);
              return (
                <label key={l.id} data-on={on || undefined}>
                  <input type="checkbox" checked={on} disabled={!on && taken.includes(l.id)} onChange={() => set({ levels: levels.filter((x) => (x.id === l.id ? !on : draft.levels.includes(x.id))).map((x) => x.id) })} {...wrong("levels")} />
                  {l.name}
                </label>
              );
            })}
          </div>
          {Say({ of: "levels" })}
        </div>
      </div>
      <div className="res-scheme__row" role="group" aria-labelledby={`${id}pt`}>
        <h3 id={`${id}pt`}>
          What makes up the 100
          <span>The tests and the exam, in order</span>
        </h3>
        <div className="res-lines">
          {draft.parts.map((p, i) => (
            <div key={p.key}>
              <div className="res-lines__one">
                <input className="input" aria-label={`Part ${i + 1}, name`} value={p.name} maxLength={LIMITS.partName} onChange={(e) => partAt(i, { name: e.target.value })} {...wrong(`parts.${i}`)} />
                <span>out of</span>
                <input className="input res-num" aria-label={`${p.name || `Part ${i + 1}`}, out of`} inputMode="numeric" value={shown(p.max)} onChange={(e) => partAt(i, { max: digits(e.target.value) })} {...wrong(`parts.${i}`)} />
                <Remove label={`Remove ${p.name || `part ${i + 1}`}`} onClick={() => set({ parts: draft.parts.filter((_, j) => j !== i) })} />
              </div>
              {Say({ of: `parts.${i}` })}
            </div>
          ))}
          <div className="res-lines__end">
            <Add off={draft.parts.length >= LIMITS.parts} onClick={() => set({ parts: [...draft.parts, { key: newKey(), name: "", max: Math.max(0, 100 - sum) || NaN }] })}>
              Add a part
            </Add>
            <p data-wrong={sum !== 100 || undefined}>
              {sum} of 100{sum !== 100 && (sum < 100 ? `, ${100 - sum} still to share out` : `, ${sum - 100} too many`)}
            </p>
          </div>
          {Say({ of: "parts" })}
        </div>
      </div>
      <div className="res-scheme__row" role="group" aria-labelledby={`${id}bt`}>
        <h3 id={`${id}bt`}>
          Grades
          <span>From the highest to the lowest</span>
        </h3>
        <div className="res-lines">
          {draft.bands.map((b, i) => (
            <div key={i}>
              <div className="res-lines__one res-lines__one--band">
                <input className="input res-num" aria-label={`Grade ${i + 1}`} value={b.grade} maxLength={LIMITS.grade} onChange={(e) => bandAt(i, { grade: e.target.value })} {...wrong(`bands.${i}`)} />
                <span>from</span>
                <input className="input res-num" aria-label={`${b.grade || `Grade ${i + 1}`} starts at`} inputMode="numeric" value={shown(b.min)} onChange={(e) => bandAt(i, { min: digits(e.target.value) })} {...wrong(`bands.${i}`)} />
                <span className="res-lines__to num">to {i === 0 ? 100 : Number.isFinite(draft.bands[i - 1]!.min) ? draft.bands[i - 1]!.min - 1 : ""}</span>
                <input className="input" aria-label={`What ${b.grade || `grade ${i + 1}`} means`} value={b.remark} maxLength={LIMITS.remark} onChange={(e) => bandAt(i, { remark: e.target.value })} {...wrong(`bands.${i}`)} />
                <Remove label={`Remove grade ${b.grade || i + 1}`} onClick={() => set({ bands: draft.bands.filter((_, j) => j !== i) })} />
              </div>
              {Say({ of: `bands.${i}` })}
            </div>
          ))}
          <div className="res-lines__end">
            <Add off={draft.bands.length >= LIMITS.bands} onClick={() => set({ bands: [...draft.bands, { grade: "", min: draft.bands.length === 0 ? 0 : NaN, remark: "" }] })}>
              Add a grade
            </Add>
          </div>
          {Say({ of: "bands" })}
        </div>
      </div>
      <div className="res-scheme__row" role="group" aria-labelledby={`${id}ct`}>
        <h3 id={`${id}ct`}>On the report card</h3>
        <div className="res-ticks">
          <label className="checkbox">
            <input type="checkbox" checked={draft.positions} onChange={(e) => set({ positions: e.target.checked })} />
            <span>
              Place in class, for each subject and overall
              <small>Students with the same mark share a place: 1st, 2nd, 2nd, 4th.</small>
            </span>
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={draft.comparisons} onChange={(e) => set({ comparisons: e.target.checked })} />
            <span>
              The class&apos;s average, highest and lowest
              <small>So a parent can see how a mark compares. Nobody is named.</small>
            </span>
          </label>
        </div>
      </div>
      <div className="res-scheme__row" role="group" aria-labelledby={`${id}rt`}>
        <h3 id={`${id}rt`}>
          What the class teacher rates
          <span>From 1 to {RATING_MAX}. Leave it empty to rate nothing</span>
        </h3>
        <div className="res-lines">
          <div className="res-ratings">
            {draft.ratings.map((r, i) => (
              <div key={r.key}>
                <div className="res-lines__one res-lines__one--rate">
                  <input className="input" aria-label={`Rating ${i + 1}`} value={r.name} maxLength={LIMITS.rating} onChange={(e) => set({ ratings: draft.ratings.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)) })} {...wrong(`ratings.${i}`)} />
                  <Remove label={`Remove ${r.name || `rating ${i + 1}`}`} onClick={() => set({ ratings: draft.ratings.filter((_, j) => j !== i) })} />
                </div>
                {Say({ of: `ratings.${i}` })}
              </div>
            ))}
          </div>
          <div className="res-lines__end">
            <Add off={draft.ratings.length >= LIMITS.ratings} onClick={() => set({ ratings: [...draft.ratings, { key: newKey(), name: "" }] })}>
              Add a rating
            </Add>
          </div>
          {Say({ of: "ratings" })}
        </div>
      </div>
    </fieldset>
  );
}

function Remove({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="btn btn--ghost btn--icon res-x" aria-label={label} onClick={onClick}>
      <X size={16} weight="bold" aria-hidden />
    </button>
  );
}
function Add({ children, off, onClick }: { children: string; off: boolean; onClick: () => void }) {
  return (
    <button type="button" className="btn btn--ghost btn--sm res-add" disabled={off} onClick={onClick}>
      <Plus size={14} weight="bold" aria-hidden /> {children}
    </button>
  );
}
