"use client";

import { useState } from "react";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { addClasses } from "@/features/schools/server/class-actions";
import { plural } from "@/lib/domain/classes/labels";
import { armProblem, planClasses, readArms, type PlannedClass } from "@/lib/domain/schools/arms";
import { schoolClassName } from "@/lib/domain/schools/names";

interface Props {
  schoolId: string;
  /** Youngest first. */
  levels: Array<{ id: string; name: string }>;
  existing: PlannedClass[];
}

const SHOWN = 24;

/** Tick the levels, type the arms once, and see every class it will make before making them. */
export function ClassMaker({ schoolId, levels, existing }: Props) {
  const [ticked, setTicked] = useState<string[]>([]);
  const [raw, setRaw] = useState("");
  const [said, setSaid] = useState("");
  const { pending, error, run } = useAction();
  const arms = readArms(raw);
  const problem = arms.map(armProblem).find(Boolean) ?? null;
  const { add, there } = planClasses(ticked, arms, existing, levels.map((l) => l.id));
  const nameOf = (c: PlannedClass) => schoolClassName(levels.find((l) => l.id === c.level)?.name ?? c.level, c.arm);
  const toggle = (id: string) => setTicked((now) => (now.includes(id) ? now.filter((t) => t !== id) : [...now, id]));

  return (
    <form
      className="sch-form"
      onSubmit={(e) => {
        e.preventDefault();
        setSaid("");
        const names = add.length;
        run(
          () => addClasses(schoolId, ticked, raw),
          () => {
            setTicked([]);
            setSaid(`${plural(names, "class", "classes")} added.`);
          },
        );
      }}
    >
      <fieldset className="tch-form__set">
        <legend className="field__label">Which levels?</legend>
        <div className="tch-picks">
          {levels.map((l) => (
            <label key={l.id} className="tch-pick">
              <input type="checkbox" checked={ticked.includes(l.id)} onChange={() => toggle(l.id)} />
              <span>{l.name}</span>
            </label>
          ))}
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setTicked(ticked.length === levels.length ? [] : levels.map((l) => l.id))}>
            {ticked.length === levels.length ? "Clear" : "All of them"}
          </button>
        </div>
      </fieldset>
      <div className="field sch-form__arms">
        <label className="field__label" htmlFor="arms">
          Arms or streams in each
        </label>
        <input id="arms" className={problem ? "input is-error" : "input"} value={raw} onChange={(e) => setRaw(e.target.value)} maxLength={300} autoComplete="off" placeholder="A, B, C" aria-invalid={problem ? true : undefined} aria-describedby="arms-note" />
        <p id="arms-note" className={problem ? "field__error" : "field__hint"} role={problem ? "alert" : undefined}>
          {problem ?? "Put commas between them: Gold, Blue or Science, Art. Leave it empty if a level has only one class."}
        </p>
      </div>
      <div className="sch-preview" aria-live="polite">
        {add.length > 0 && (
          <>
            <p>This adds {plural(add.length, "class", "classes")}:</p>
            <ul>
              {add.slice(0, SHOWN).map((c) => (
                <li key={`${c.level}|${c.arm}`}>{nameOf(c)}</li>
              ))}
              {add.length > SHOWN && <li>and {add.length - SHOWN} more</li>}
            </ul>
          </>
        )}
        {there.length > 0 && <p>{there.length > 4 ? `${there.length} of these are` : `${there.map(nameOf).join(", ")} ${there.length === 1 ? "is" : "are"}`} there already.</p>}
      </div>
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending || add.length === 0 || problem !== null}>
          {pending ? "Adding…" : add.length > 0 ? `Add ${plural(add.length, "class", "classes")}` : "Add classes"}
        </button>
        {said && !pending && <span className="tch-saved" role="status">{said}</span>}
      </div>
    </form>
  );
}
