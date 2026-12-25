"use client";

import { useId, useRef, useState } from "react";
import { plural } from "@/lib/domain/classes/labels";
import { scaledTo, type Line } from "@/lib/domain/school-results/entry";
import type { ResultPart } from "@/lib/domain/school-results/types";
import type { TestToUse } from "@/lib/server/school-results/from-test";
import { classTests } from "../../server/results-actions";

interface Props {
  sheetId: string;
  subjectKey: string;
  lines: Line[];
  parts: ResultPart[];
  /** What a cell shows now. */
  textOf: (studentId: string, partKey: string) => string;
  onFill: (cells: Array<{ studentId: string; partKey: string; text: string }>, words: string) => void;
}

/** Fills one part from a class test they sat in Mindspark. Every mark is shown before any is used. */
export function FromTest({ sheetId, subjectKey, lines, parts, textOf, onFill }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [tests, setTests] = useState<TestToUse[] | null>(null);
  const [testId, setTestId] = useState("");
  const [partKey, setPartKey] = useState(parts[0]!.key);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open() {
    setError(null);
    setReplace(false);
    dialog.current?.showModal();
    const got = await classTests(sheetId, subjectKey).catch(() => ({ ok: false as const, message: "That didn't reach us. Check your connection and try again." }));
    if (!got.ok) return setError(got.message);
    setTests(got.tests);
    setTestId((now) => now || (got.tests[0]?.id ?? ""));
  }

  const test = tests?.find((t) => t.id === testId);
  const part = parts.find((p) => p.key === partKey)!;
  const rows = test ? lines.map((l) => ({ line: l, right: test.right[l.id], now: textOf(l.id, partKey) })) : [];
  const sat = rows.filter((r): r is typeof r & { right: number } => r.right !== undefined);
  const taken = sat.filter((r) => r.now !== "" && r.now !== String(scaledTo(r.right, test!.outOf, part.max)));
  const use = sat.filter((r) => replace || r.now === "");
  return (
    <>
      <button type="button" className="btn btn--secondary" onClick={() => void open()}>
        Use a class test
      </button>
      <dialog ref={dialog} className="exam-dialog tch-dialog res-test" aria-labelledby={id}>
        <h2 id={id}>Fill a column from a class test</h2>
        {error ? (
          <p className="field__error" role="alert">
            {error}
          </p>
        ) : !tests ? (
          <p role="status">Looking for this class&apos;s tests…</p>
        ) : !test ? (
          <p>This class hasn&apos;t finished a Mindspark test in this subject yet. When a test has closed, its marks can be used here.</p>
        ) : (
          <div className="tch-dialog__body">
            <div className="res-test__choose">
              <div className="field">
                <label className="field__label" htmlFor={`${id}t`}>
                  Test
                </label>
                <select id={`${id}t`} className="select" value={testId} onChange={(e) => setTestId(e.target.value)}>
                  {tests.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}, out of {t.outOf}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label className="field__label" htmlFor={`${id}p`}>
                  Column to fill
                </label>
                <select id={`${id}p`} className="select" value={partKey} onChange={(e) => setPartKey(e.target.value)}>
                  {parts.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name}, out of {p.max}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="res-test__list" tabIndex={0} role="region" aria-label="The marks this gives">
              <table className="sch-table">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col" className="sch-table__num">Test</th>
                    <th scope="col" className="sch-table__num">Becomes</th>
                    <th scope="col" className="sch-table__num">Now</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ line, right, now }) => (
                    <tr key={line.id} data-out={right === undefined || undefined}>
                      <th scope="row">{line.name}</th>
                      <td className="sch-table__num">{right === undefined ? "No result" : `${right} of ${test.outOf}`}</td>
                      <td className="sch-table__num">
                        <b>{right === undefined ? "" : scaledTo(right, test.outOf, part.max)}</b>
                      </td>
                      <td className="sch-table__num">{now}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Scores are made to fit {part.max}, to the nearest whole mark.{sat.length < rows.length && ` ${plural(rows.length - sat.length, "student")} without a result ${rows.length - sat.length === 1 ? "is" : "are"} left as ${rows.length - sat.length === 1 ? "it is" : "they are"}.`}
            </p>
            {taken.length > 0 && (
              <label className="checkbox">
                <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
                <span>Also replace the {plural(taken.length, "different mark")} already in this column</span>
              </label>
            )}
          </div>
        )}
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()}>
            {test ? "Cancel" : "Close"}
          </button>
          {test && (
            <button
              type="button"
              className="btn btn--primary"
              disabled={use.length === 0}
              onClick={() => {
                onFill(use.map((r) => ({ studentId: r.line.id, partKey, text: String(scaledTo(r.right, test.outOf, part.max)) })), `Filled ${plural(use.length, "mark")} from ${test.title}.`);
                dialog.current?.close();
              }}
            >
              {use.length === 0 ? "Nothing to fill" : `Fill ${plural(use.length, "mark")}`}
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
