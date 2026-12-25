"use client";

import { MAX_ADMISSION, MAX_NAME } from "@/lib/domain/school-lists/names";
import type { ClassChoice } from "@/lib/server/school-lists/list";
import type { DraftRow } from "../lib/list-draft";

interface Props {
  row: DraftRow;
  classes: ClassChoice[];
  edit: (patch: Partial<Pick<DraftRow, "name" | "classId" | "admissionNo">>) => void;
  tick: (on: boolean) => void;
}

export function CheckRow({ row, classes, edit, tick }: Props) {
  const wrong = (field: string) => row.notes.some((n) => n.kind === "stop" && n.field === field) || undefined;
  const near = classes.filter((c) => row.near.includes(c.id));
  const rest = classes.filter((c) => !row.near.includes(c.id));
  const notes = `notes-${row.key}`;
  const says = row.notes.length > 0 ? notes : undefined;
  const option = (c: ClassChoice) => (
    <option key={c.id} value={c.id}>
      {c.name}
    </option>
  );
  return (
    <tr data-off={!row.on || undefined}>
      <td data-cell="tick">
        <input type="checkbox" checked={row.on} disabled={row.stopped} onChange={(e) => tick(e.target.checked)} aria-label={`Add ${row.name}`} aria-describedby={says} />
      </td>
      <td data-cell="name">
        <input className="input" value={row.name} maxLength={MAX_NAME} onChange={(e) => edit({ name: e.target.value })} aria-label="Name" aria-invalid={wrong("name")} aria-describedby={says} />
      </td>
      <td data-cell="class">
        <select className="select" value={row.classId ?? ""} onChange={(e) => edit({ classId: e.target.value || null })} aria-label={`Class for ${row.name}`} aria-invalid={wrong("class")} aria-describedby={says}>
          <option value="">Choose</option>
          {near.length > 0 ? (
            <>
              <optgroup label="Perhaps">{near.map(option)}</optgroup>
              <optgroup label="Others">{rest.map(option)}</optgroup>
            </>
          ) : (
            classes.map(option)
          )}
        </select>
      </td>
      <td data-cell="number">
        <input className="input" value={row.admissionNo} maxLength={MAX_ADMISSION} onChange={(e) => edit({ admissionNo: e.target.value })} placeholder="Admission no." aria-label={`Admission number for ${row.name}`} aria-invalid={wrong("admission")} aria-describedby={says} />
      </td>
      <td data-cell="notes" id={notes}>
        {row.notes.map((n) => (
          <span key={n.text} data-kind={n.kind}>
            {n.text}
          </span>
        ))}
      </td>
    </tr>
  );
}
