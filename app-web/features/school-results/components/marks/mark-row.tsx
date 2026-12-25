"use client";

import { memo, useState } from "react";
import { markText, readMark, type Line } from "@/lib/domain/school-results/entry";
import type { GradeBand, Marks, ResultPart } from "@/lib/domain/school-results/types";
import { gradeFor, missingParts, printed, takesSubject, tenthsOf } from "@/lib/domain/school-results/work-out";

export interface RowHandlers {
  type: (studentId: string, partKey: string, text: string) => void;
  leave: (studentId: string, partKey: string) => void;
  enter: (row: number, part: number) => void;
  /** True when the key was used to move. */
  move: (row: number, part: number, event: React.KeyboardEvent<HTMLInputElement>) => boolean;
  undo: (studentId: string, partKey: string) => void;
  paste: (row: number, part: number, text: string) => boolean;
}

interface Props {
  row: number;
  line: Line;
  parts: ResultPart[];
  bands: GradeBand[];
  saved: Marks | undefined;
  typed: Record<string, string> | undefined;
  /** Parts somebody else changed at the same time. */
  clashing: string;
  closed: boolean;
  on: RowHandlers;
}

/** One student. The total is worked out as it is typed; a grade only once every part has a mark. */
export const MarkRow = memo(function MarkRow({ row, line, parts, bands, saved, typed, clashing, closed, on }: Props) {
  const [here, setHere] = useState<string | null>(null);
  const reads = parts.map((p) => ({ part: p, text: typed?.[p.key] ?? markText(saved?.[p.key]) })).map((c) => ({ ...c, read: readMark(c.text, c.part.max) }));
  const marks: Marks = Object.fromEntries(reads.map(({ part, read }) => [part.key, read.ok ? read.mark : null]));
  const takes = takesSubject(marks, parts);
  const whole = takes && missingParts(marks, parts).length === 0;
  const total = printed(tenthsOf(marks, parts));
  // "1" on the way to "12" is no mistake; a number that is already too big is.
  const problems = reads.flatMap(({ part, read }) => (!read.ok && (here !== part.key || read.problem.includes("out of")) ? [{ part, problem: read.problem }] : []));
  return (
    <>
      <tr data-row={row}>
        <td className="res-marks__n">{row + 1}</td>
        <th scope="row">
          {line.name}
          {line.admissionNo && <span>{line.admissionNo}</span>}
        </th>
        {reads.map(({ part, text, read }, i) =>
          closed ? (
            <td key={part.key} className="res-marks__done">
              {text || <span className="visually-hidden">No mark</span>}
            </td>
          ) : (
            <td key={part.key}>
              <input
                className="res-marks__cell"
                data-cell={`${row}-${i}`}
                inputMode="decimal"
                enterKeyHint="next"
                autoComplete="off"
                maxLength={8}
                aria-label={`${line.name}, ${part.name}, out of ${part.max}`}
                aria-invalid={problems.some((p) => p.part === part) || undefined}
                aria-describedby={problems.some((p) => p.part === part) ? `wrong-${line.id}` : undefined}
                data-clash={clashing.split(",").includes(part.key) || undefined}
                data-abs={(read.ok && read.mark === "absent") || undefined}
                value={text}
                onChange={(e) => on.type(line.id, part.key, e.target.value)}
                onFocus={(e) => {
                  setHere(part.key);
                  on.enter(row, i);
                  e.currentTarget.select();
                }}
                onBlur={() => {
                  setHere(null);
                  on.leave(line.id, part.key);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") on.undo(line.id, part.key);
                  else if (on.move(row, i, e)) e.preventDefault();
                }}
                onPaste={(e) => {
                  if (on.paste(row, i, e.clipboardData.getData("text/plain"))) e.preventDefault();
                }}
              />
            </td>
          ),
        )}
        <td className="res-marks__total" data-part={takes && !whole ? true : undefined}>
          {takes ? total : "–"}
        </td>
        <td className="res-marks__grade">{whole ? gradeFor(total, bands).grade : ""}</td>
      </tr>
      {problems.length > 0 && (
        <tr className="res-marks__wrong">
          <td colSpan={parts.length + 4}>
            <p id={`wrong-${line.id}`} role="alert">
              {problems.map(({ part, problem }) => `${line.name}, ${part.name}: ${problem}`).join(" ")}
            </p>
          </td>
        </tr>
      )}
    </>
  );
});
