"use client";

import { CheckCircle, Plus, WarningCircle } from "@phosphor-icons/react";
import { MathText } from "@/components/ui/math-text";
import type { PublicMeasurementLab } from "@/lib/content/lab-schema";
import type { ReadingsCheck } from "@/lib/domain/labs/types";
import { TableScroll } from "./table-scroll";

interface Props {
  columns: PublicMeasurementLab["table"]["columns"];
  /** Which columns the student works out (shown with a small "work out" note). */
  derived: ReadonlySet<string>;
  /** Columns whose values may be below zero: phones then show a keyboard with a minus sign. */
  signed: ReadonlySet<string>;
  rowLabels?: string[];
  maxRows: number;
  cells: string[][];
  check: ReadingsCheck | null;
  /** The table changed since it was checked: verdicts are shown faded. */
  stale: boolean;
  pending: boolean;
  onChange: (row: number, column: number, value: string) => void;
  onAddRow: () => void;
  onCheck: () => void;
}

/** The results table as a practical notebook has it: one row per reading, a column per quantity with its unit. */
export function ResultsTable({ columns, derived, signed, rowLabels, maxRows, cells, check, stale, pending, onChange, onAddRow, onCheck }: Props) {
  const reasons: Array<{ key: string; text: string }> = [];
  cells.forEach((_, r) => {
    for (const col of columns) {
      const cell = check?.rows[r]?.cells[col.id];
      if (cell && !cell.ok && cell.reason) reasons.push({ key: `${r}-${col.id}`, text: `${rowLabels?.[r] ?? `Row ${r + 1}`}, ${plain(col.label)}: ${cell.reason}` });
    }
  });

  return (
    <div className="lab-table" data-stale={stale || undefined}>
      <TableScroll>
        <table>
          <caption className="sr-only">Results table. Type each reading; the server checks them when you press Check my readings.</caption>
          <thead>
            <tr>
              <th scope="col" className="lab-table__rowhead">{rowLabels ? "Run" : "#"}</th>
              {columns.map((col) => (
                <th scope="col" key={col.id}>
                  <span className="lab-table__label">
                    <MathText text={col.label} />
                  </span>
                  <span className="lab-table__unit">{col.unit ? `/ ${col.unit}` : ""}</span>
                  {derived.has(col.id) && <span className="lab-table__derived">work out</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cells.map((row, r) => (
              <tr key={r}>
                <th scope="row" className="lab-table__rowhead">{rowLabels?.[r] ?? r + 1}</th>
                {columns.map((col, c) => {
                  const cell = stale ? undefined : check?.rows[r]?.cells[col.id];
                  const id = `cell-${r}-${col.id}`;
                  return (
                    <td key={col.id} data-state={cell ? (cell.ok ? "ok" : "bad") : undefined}>
                      <input
                        id={id}
                        className="lab-table__input num"
                        inputMode={signed.has(col.id) ? "text" : "decimal"}
                        autoComplete="off"
                        value={row[c] ?? ""}
                        placeholder={(0).toFixed(col.decimals)}
                        aria-label={`${rowLabels?.[r] ?? `Row ${r + 1}`}, ${plain(col.label)}${col.unit ? ` in ${col.unit}` : ""}`}
                        aria-invalid={cell && !cell.ok ? true : undefined}
                        aria-describedby={cell && !cell.ok ? `why-${r}-${col.id}` : undefined}
                        onChange={(e) => onChange(r, c, e.target.value)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>

      {!rowLabels && cells.length < maxRows && (
        <button type="button" className="btn btn--ghost btn--sm lab-table__add" onClick={onAddRow}>
          <Plus size={16} aria-hidden /> Add a row
        </button>
      )}

      {check && !stale && (check.problems.length > 0 || reasons.length > 0) && (
        <ul className="lab-table__reasons" aria-label="What to fix">
          {check.problems.map((p) => (
            <li key={p} className="is-table">
              <WarningCircle size={16} weight="fill" aria-hidden />
              {p}
            </li>
          ))}
          {reasons.map((r) => (
            <li key={r.key} id={`why-${r.key}`}>
              <WarningCircle size={16} weight="fill" aria-hidden />
              {r.text}
            </li>
          ))}
        </ul>
      )}
      {check?.complete && !stale && (
        <p className="lab-ok" role="status">
          <CheckCircle size={18} weight="fill" aria-hidden /> Every reading checks out against the apparatus.
        </p>
      )}

      <div className="lab-table__actions">
        <button type="button" className="btn btn--primary" onClick={onCheck} disabled={pending}>
          {pending ? "Checking…" : check && !stale ? "Check again" : "Check my readings"}
        </button>
        <span className="lab-table__note">Readings are checked against the apparatus, allowing for a fair measuring error.</span>
      </div>
    </div>
  );
}

/** A column label without its maths markers, for screen-reader names and reason lines. */
function plain(label: string): string {
  return label.replace(/\$/g, "").replace(/\^2/g, "²").replace(/\\[a-z]+/g, "").trim();
}
