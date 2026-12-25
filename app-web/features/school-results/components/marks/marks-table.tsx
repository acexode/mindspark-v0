"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { plural } from "@/lib/domain/classes/labels";
import { gapsIn, placePaste, readMark, type Line } from "@/lib/domain/school-results/entry";
import type { GradeBand, Marks, ResultPart } from "@/lib/domain/school-results/types";
import { cellId } from "../../lib/marks-desk";
import { useMarksDesk } from "../../lib/use-marks-desk";
import { SaveStatus } from "../save-status";
import { Clashes } from "./clashes";
import { FromTest } from "./from-test";
import { HandIn } from "./hand-in";
import { MarkRow, type RowHandlers } from "./mark-row";

export interface MarksTableProps {
  sheetId: string;
  subjectKey: string;
  subject: string;
  className: string;
  staffId: string;
  parts: ResultPart[];
  bands: GradeBand[];
  lines: Line[];
  marks: Record<string, Marks>;
  /** They may see this subject's class tests, and there are lessons to test it with. */
  canUseTests: boolean;
}
type Cells = Array<{ studentId: string; partKey: string; text: string }>;

/** The table teachers type marks in. It works like the spreadsheet they know, and saves itself. */
export function MarksTable({ sheetId, subjectKey, subject, className, staffId, parts, bands, lines, marks, canUseTests }: MarksTableProps) {
  const { desk, state, outbox, unread } = useMarksDesk({ sheetId, subjectKey, staffId, parts, lines, marks });
  const table = useRef<HTMLTableElement>(null);
  const at = useRef({ row: 0, part: 0 });
  /** The last paste or fill, in words, and what was in those cells before it. */
  const [filled, setFilled] = useState<{ words: string; before: Cells } | null>(null);
  const stopped = outbox.status === "stopped";

  const go = useCallback((row: number, part: number) => {
    const cell = table.current?.querySelector<HTMLInputElement>(`[data-cell="${row}-${part}"]`);
    cell?.focus();
    cell?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return Boolean(cell);
  }, []);

  const fill = useCallback(
    (cells: Cells, words: string) => {
      if (!desk) return;
      setFilled({ words, before: cells.map((c) => ({ ...c, text: desk.textOf(cellId(c.studentId, c.partKey)) })) });
      desk.typeAll(cells);
      cells.forEach((c) => desk.leave(cellId(c.studentId, c.partKey)));
    },
    [desk],
  );

  const on = useMemo<RowHandlers>(
    () => ({
      type: (s, p, text) => desk?.type(cellId(s, p), text),
      leave: (s, p) => desk?.leave(cellId(s, p)),
      undo: (s, p) => {
        const mark = desk?.savedMark(cellId(s, p));
        desk?.type(cellId(s, p), mark === "absent" ? "Abs" : mark === null || mark === undefined ? "" : String(mark));
      },
      enter: (row, part) => void (at.current = { row, part }),
      move: (row, part, e) => {
        const { selectionStart: from, selectionEnd: to, value } = e.currentTarget;
        const all = from === 0 && to === value.length;
        if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "ArrowUp") {
          const up = e.key === "ArrowUp" || (e.key === "Enter" && e.shiftKey);
          // Enter at the bottom of a column goes on to the top of the next.
          if (!go(row + (up ? -1 : 1), part) && e.key === "Enter" && !up) go(0, part + 1);
          return true;
        }
        if (e.key === "ArrowLeft" && (all || to === 0)) return go(row, part - 1) || all;
        if (e.key === "ArrowRight" && (all || from === value.length)) return go(row, part + 1) || all;
        return false;
      },
      paste: (row, part, text) => {
        if (!/[\t\n\r]/.test(text.replace(/[\r\n]+$/, ""))) return false; // one mark goes in like any typing
        const p = placePaste(text, { row, part }, lines, parts);
        const said = [
          p.cells.length === 0 ? "No marks could be read from that." : `Pasted ${plural(p.cells.length, "mark")}${p.byName ? ", each to the student named beside it" : `, from ${p.first} to ${p.last}. Check the first and the last`}.`,
          p.unknown.length > 0 ? `Not on this list: ${p.unknown.slice(0, 6).join(", ")}${p.unknown.length > 6 ? ` and ${p.unknown.length - 6} more` : ""}.` : "",
          p.over > 0 ? `${plural(p.over, "line")} below the last student ${p.over === 1 ? "was" : "were"} left out, so your list is longer than this one. Check a few names, or undo.` : "",
          p.wide ? `Columns after ${parts.at(-1)!.name} were left out.` : "",
        ];
        fill(p.cells, said.filter(Boolean).join(" "));
        return true;
      },
    }),
    [desk, fill, go, lines, parts],
  );

  const now: Record<string, Marks> = Object.fromEntries(
    lines.map((l) => [
      l.id,
      Object.fromEntries(
        parts.map((p) => {
          const text = state.typed[l.id]?.[p.key];
          const read = text === undefined ? null : readMark(text, p.max);
          return [p.key, read ? (read.ok ? read.mark : null) : (state.saved[l.id]?.[p.key] ?? null)];
        }),
      ),
    ]),
  );
  const gaps = gapsIn(lines, now, parts);
  const complete = lines.length - gaps.without.length - gaps.parts.length;
  const blocked = unread.length > 0 ? "Put the marks shown in red right first." : state.clashes.length > 0 ? "Say which mark is right at the top of the table first." : state.gone.length > 0 ? "The class list has changed. Reload the page first." : stopped ? outbox.message : null;
  return (
    <div className="res-desk">
      {stopped && outbox.pending > 0 && (
        <p className="banner banner--error" role="alert">
          <span>
            {outbox.message} {plural(outbox.pending, "mark")} you typed {outbox.pending === 1 ? "was" : "were"} not saved. {outbox.pending === 1 ? "It is" : "They are"} still here and kept on this computer.
          </span>
        </p>
      )}
      {state.gone.length > 0 && (
        <p className="banner banner--error" role="alert">
          <span>
            {state.gone.map((id) => lines.find((l) => l.id === id)?.name).join(", ")}: no longer on the class list, so {state.gone.length === 1 ? "this student's" : "these students'"} new marks were not saved. Reload the page to see the list as it is.
          </span>
        </p>
      )}
      {desk && <Clashes clashes={state.clashes} desk={desk} lines={lines} parts={parts} />}
      {filled && (
        <p className="res-filled" role="status">
          <span>{filled.words}</span>
          {filled.before.length > 0 && (
            <button type="button" className="res-link" onClick={() => (desk?.typeAll(filled.before), filled.before.forEach((c) => desk?.leave(cellId(c.studentId, c.partKey))), setFilled(null))}>
              Undo
            </button>
          )}
          <button type="button" className="res-link" onClick={() => setFilled(null)}>
            OK
          </button>
        </p>
      )}
      <div className="sch-tablewrap res-marks__wrap">
        <table className="res-marks" ref={table}>
          <MarksHead parts={parts} />
          <tbody>
            {lines.map((line, row) => (
              <MarkRow key={line.id} row={row} line={line} parts={parts} bands={bands} saved={state.saved[line.id]} typed={state.typed[line.id]} clashing={state.clashes.filter((c) => c.id.startsWith(`${line.id}|`)).map((c) => c.id.split("|")[1]).join(",")} closed={false} on={on} />
            ))}
          </tbody>
        </table>
      </div>
      <div className="sl-bar res-bar">
        <div className="res-bar__say">
          <SaveStatus outbox={outbox} saved={state.gone.length > 0 ? "Everyone else's marks are saved" : undefined} thing="mark" wrong={unread.length} onRetry={() => desk?.outbox.retry()} />
          <p>
            {complete} of {lines.length} have every mark
          </p>
        </div>
        <button
          type="button"
          className="btn btn--secondary res-bar__abs"
          // Keeps the cell, and the phone's keyboard, where they are.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => {
            const { row, part } = at.current;
            const line = lines[row];
            if (!line || !parts[part]) return;
            desk?.type(cellId(line.id, parts[part].key), "Abs");
            if (!go(row + 1, part)) go(row, part);
          }}
        >
          Absent
        </button>
        {canUseTests && <FromTest sheetId={sheetId} subjectKey={subjectKey} lines={lines} parts={parts} textOf={(s, p) => desk?.textOf(cellId(s, p)) ?? ""} onFill={fill} />}
        <HandIn desk={desk} sheetId={sheetId} subjectKey={subjectKey} subject={subject} className={className} lines={lines} parts={parts} blocked={blocked} />
      </div>
    </div>
  );
}

function MarksHead({ parts }: { parts: ResultPart[] }) {
  return (
    <thead>
      <tr>
        <td />
        <th scope="col">Student</th>
        {parts.map((p) => (
          <th scope="col" key={p.key}>
            {p.name}
            <span>out of {p.max}</span>
          </th>
        ))}
        <th scope="col">
          Total<span>out of 100</span>
        </th>
        <th scope="col">Grade</th>
      </tr>
    </thead>
  );
}

const STILL: RowHandlers = { type: () => undefined, leave: () => undefined, undo: () => undefined, enter: () => undefined, move: () => false, paste: () => false };

/** The same table once it is closed: to read, not to type in. */
export function MarksRead({ parts, bands, lines, marks }: Pick<MarksTableProps, "parts" | "bands" | "lines" | "marks">) {
  return (
    <div className="sch-tablewrap res-marks__wrap">
      <table className="res-marks">
        <MarksHead parts={parts} />
        <tbody>
          {lines.map((line, row) => (
            <MarkRow key={line.id} row={row} line={line} parts={parts} bands={bands} saved={marks[line.id]} typed={undefined} clashing="" closed on={STILL} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
