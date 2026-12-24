"use client";

import { useState } from "react";
import { CaretLeft } from "@phosphor-icons/react";
import { ROLE_WORDS, ROLES, type Role } from "@/lib/domain/school-lists/columns";
import type { ClassChoice } from "@/lib/server/school-lists/list";
import type { Draft, DraftRow, rowsOf } from "../lib/list-draft";
import { CheckRow } from "./check-row";

interface Props {
  draft: Draft;
  read: ReturnType<typeof rowsOf>;
  classes: ClassChoice[];
  change: (draft: Draft) => void;
  back: () => void;
  add: () => void;
  pending: boolean;
}

const PAGE = 60;
const people = (n: number) => (n === 1 ? "1 student" : `${n} students`);

/** What we understood, ready to be put right. */
export function CheckList({ draft, read, classes, change, back, add, pending }: Props) {
  const { rows, columns, saysClass } = read;
  // Kept as they were when the list was read, so a row doesn't vanish from under the person correcting it.
  const [first] = useState(() => new Set(rows.filter((r) => r.notes.length > 0).map((r) => r.key)));
  const look = rows.filter((r) => r.notes.length > 0 || first.has(r.key));
  const [view, setView] = useState<"look" | "all">(look.length > 0 && look.length < rows.length ? "look" : "all");
  const [shown, setShown] = useState(PAGE);
  const [showColumns, setShowColumns] = useState(false);
  const adding = rows.filter((r) => r.on);
  const stopped = rows.filter((r) => r.stopped && draft.ticks.get(r.key) !== false).length;
  const left = rows.length - adding.length - stopped;
  const listed = view === "look" ? look : rows;
  const split = columns.roles.includes("surname") && (columns.roles.includes("first") || columns.roles.includes("other"));
  const ignored = columns.headings?.filter((h, i) => h && columns.roles[i] === "skip") ?? [];

  const edit = (row: DraftRow, patch: Partial<Pick<DraftRow, "name" | "classId" | "admissionNo">>) => change({ ...draft, edits: new Map(draft.edits).set(row.key, { ...draft.edits.get(row.key), ...patch }) });
  const setRole = (at: number, role: Role) =>
    // One column for each thing: whatever held it before is left out.
    change({ ...draft, roles: columns.roles.map((r, i) => (i === at ? role : r === role && role !== "skip" ? "skip" : r)) });

  return (
    <div className="sl-check">
      <button type="button" className="tch-back sl-linkish" onClick={back}>
        <CaretLeft size={14} weight="bold" aria-hidden /> Paste a different list
      </button>
      <div className="sl-check__sum" role="status">
        <p>
          We read <b>{people(rows.length)}</b>.{" "}
          {adding.length === rows.length ? "Everything looks right. Have a look before you add them." : [stopped > 0 && `${stopped} ${stopped === 1 ? "needs" : "need"} something put right`, left > 0 && `${left} ${left === 1 ? "is" : "are"} left out`].filter(Boolean).join(", ") + "."}
        </p>
        {ignored.length > 0 && <p className="sl-quiet">Not kept: {ignored.join(", ")}.</p>}
      </div>

      {!saysClass && (
        <div className="field sl-forall">
          <label className="field__label" htmlFor="for-all">
            The list doesn&apos;t say which class. Put everyone in
          </label>
          <select id="for-all" className="select" value={draft.classForAll ?? ""} onChange={(e) => change({ ...draft, classForAll: e.target.value || null })}>
            <option value="">Choose a class</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="sl-columns">
        <button type="button" className="sl-linkish" aria-expanded={showColumns} aria-controls="list-columns" onClick={() => setShowColumns((v) => !v)}>
          {showColumns ? "Hide the columns" : "Something in the wrong column?"}
        </button>
        {showColumns && (
          <div id="list-columns" className="sl-columns__set">
            {columns.roles.map((role, i) => (
              <div className="field" key={i}>
                <label className="field__label" htmlFor={`col-${i}`}>
                  {columns.headings?.[i] || `Column ${i + 1}`}
                </label>
                <select id={`col-${i}`} className="select" value={role} onChange={(e) => setRole(i, e.target.value as Role)}>
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_WORDS[r]}
                    </option>
                  ))}
                </select>
                <span className="field__hint sl-clip">{draft.grid.slice(columns.headingRow + 1).find((r) => r[i])?.[i] ?? "Empty"}</span>
              </div>
            ))}
            {split && (
              <label className="checkbox">
                <input type="checkbox" checked={draft.surnameFirst} onChange={(e) => change({ ...draft, surnameFirst: e.target.checked })} />
                Write the surname first
              </label>
            )}
          </div>
        )}
      </div>

      {look.length > 0 && look.length < rows.length && (
        <div className="sl-views" role="group" aria-label="Show">
          <button type="button" aria-pressed={view === "look"} onClick={() => setView("look")}>
            To look at ({look.length})
          </button>
          <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")}>
            Everyone ({rows.length})
          </button>
        </div>
      )}
      <table className="sl-table sl-table--edit">
        <thead>
          <tr>
            <th scope="col">Add</th>
            <th scope="col">Name</th>
            <th scope="col">Class</th>
            <th scope="col">Admission no.</th>
            <th scope="col">To look at</th>
          </tr>
        </thead>
        <tbody>
          {listed.slice(0, shown).map((row) => (
            <CheckRow key={row.key} row={row} classes={classes} edit={(patch) => edit(row, patch)} tick={(on) => change({ ...draft, ticks: new Map(draft.ticks).set(row.key, on) })} />
          ))}
        </tbody>
      </table>
      {listed.length > shown && (
        <button type="button" className="btn btn--secondary sl-more" onClick={() => setShown((n) => n + 200)}>
          Show more ({listed.length - shown} left)
        </button>
      )}

      <div className="sl-bar">
        <p>
          {stopped > 0 ? `The ${stopped === 1 ? "row" : `${stopped} rows`} not put right won't be added. You can add ${stopped === 1 ? "it" : "them"} later.` : "No log-ins are made yet. That's the next step."}
        </p>
        <button type="button" className="btn btn--primary" disabled={pending || adding.length === 0} onClick={add}>
          {pending ? "Adding…" : `Add ${people(adding.length)}`}
        </button>
      </div>
    </div>
  );
}
