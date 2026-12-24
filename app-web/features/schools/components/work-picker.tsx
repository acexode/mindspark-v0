"use client";

import type { FreeWork } from "@/lib/domain/schools/work";

export const workId = (w: Pick<FreeWork, "classId" | "subjectKey">) => `${w.classId}|${w.subjectKey}`;

/** Class by class, the subjects nobody teaches yet. */
export function WorkPicker({ work, chosen, onChange }: { work: FreeWork[]; chosen: string[]; onChange: (chosen: string[]) => void }) {
  const classes = [...new Map(work.map((w) => [w.classId, w.className]))];
  return (
    <div className="sch-work">
      {classes.map(([id, name]) => (
        <fieldset key={id}>
          <legend>{name}</legend>
          <div>
            {work
              .filter((w) => w.classId === id)
              .map((w) => (
                <label key={workId(w)} className="checkbox">
                  <input type="checkbox" checked={chosen.includes(workId(w))} onChange={(e) => onChange(e.target.checked ? [...chosen, workId(w)] : chosen.filter((c) => c !== workId(w)))} />
                  <span>
                    {w.subject}
                    <span className="visually-hidden">, {name}</span>
                  </span>
                </label>
              ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
