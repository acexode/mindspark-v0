"use client";

import { useId, useState } from "react";
import { plural } from "@/lib/domain/classes/labels";
import type { GradeBand } from "@/lib/domain/school-results/types";
import { commentProblem } from "../../lib/notes-desk";

interface Props {
  bands: GradeBand[];
  students: Array<{ id: string; average: number | null; written: boolean }>;
  onAdd: (ids: string[], comment: string) => void;
}

/** One comment for everybody whose average falls in a grade. It never writes over a comment somebody already has. */
export function SameForMany({ bands, students, onAdd }: Props) {
  const id = useId();
  const [band, setBand] = useState("all");
  const [text, setText] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  // The average is graded as it is printed on the card, rounded to a whole number like any total.
  const bandOf = (average: number) => bands.findIndex((b) => Math.round(average) >= b.min);
  const waiting = (key: string) => students.filter((s) => !s.written && s.average !== null && (key === "all" || bandOf(s.average) === Number(key)));
  const who = waiting(band);
  const problem = commentProblem(text);
  return (
    <details className="sch-more res-same">
      <summary>
        Write one comment for many
        <span>For everyone whose average falls in a grade. Students who have a comment keep it.</span>
      </summary>
      <div className="res-same__form">
        <div className="field">
          <label className="field__label" htmlFor={`${id}b`}>
            Whose average is
          </label>
          <select id={`${id}b`} className="select" value={band} onChange={(e) => (setBand(e.target.value), setSaid(null))}>
            <option value="all">Anything ({waiting("all").length} without a comment)</option>
            {bands.map((b, i) => (
              <option key={b.grade} value={i}>
                {i === 0 ? `${b.min} and over` : `${b.min} to ${bands[i - 1]!.min - 1}`}, {b.remark} ({waiting(String(i)).length})
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="field__label" htmlFor={`${id}t`}>
            Comment
          </label>
          <input id={`${id}t`} className={problem ? "input is-error" : "input"} value={text} onChange={(e) => (setText(e.target.value), setSaid(null))} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}p` : undefined} />
          {problem && (
            <p className="field__error" id={`${id}p`} role="alert">
              {problem}
            </p>
          )}
        </div>
        <button
          type="button"
          className="btn btn--secondary"
          disabled={!text.trim() || problem !== null || who.length === 0}
          onClick={() => {
            onAdd(who.map((s) => s.id), text.trim());
            setSaid(`Added to ${plural(who.length, "student")}.`);
            setText("");
          }}
        >
          Add to {plural(who.length, "student")}
        </button>
        {said && <p role="status">{said}</p>}
      </div>
    </details>
  );
}
