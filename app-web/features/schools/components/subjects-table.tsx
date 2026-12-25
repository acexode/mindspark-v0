"use client";

import { useRef, useState } from "react";
import { CheckCircle, Plus, Warning } from "@phosphor-icons/react";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { saveSubjects } from "@/features/schools/server/class-actions";
import { subjectProblem, type SubjectLine, type SubjectRow } from "@/lib/domain/schools/subjects";
import { tidy } from "@/lib/domain/classes/words";

interface Props {
  schoolId: string;
  rows: SubjectRow[];
  /** Levels the school has classes at. */
  levels: Array<{ id: string; name: string }>;
  /** Names worth suggesting to someone typing. */
  suggestions: string[];
  setup?: boolean;
}

type Change = { taught: boolean; levels: Record<string, boolean> };
const idOf = (row: SubjectRow) => row.key ?? row.subjectId ?? row.name;

/** Every subject against every level, ticked like a sheet of squared paper. Nothing changes until it is saved. */
export function SubjectsTable({ schoolId, rows, levels, suggestions, setup }: Props) {
  const [typed, setTyped] = useState<SubjectRow[]>([]);
  const [changes, setChanges] = useState<Record<string, Change>>({});
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [ask, setAsk] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const { pending, error, run } = useAction();
  const known = new Set(rows.map((r) => r.name.toLowerCase()));
  const all = [...rows, ...typed.filter((t) => !known.has(t.name.toLowerCase()))];
  const count = all.filter((r) => (changes[idOf(r)] ?? r).taught).length;

  const change = (row: SubjectRow, next: Change) => {
    setSaved(false);
    setChanges((c) => ({ ...c, [idOf(row)]: next }));
  };
  const suits = (row: SubjectRow) => Object.fromEntries(levels.map((l) => [l.id, row.lessons.length === 0 || row.lessons.includes(l.id)]));
  const cell = (row: SubjectRow, level: string) => {
    const now = changes[idOf(row)];
    if (now && !now.taught) return "none";
    if (now?.levels[level] !== undefined) return now.levels[level] ? "all" : "none";
    return row.cells[level] ?? "none";
  };
  const tickRow = (row: SubjectRow, taught: boolean) => change(row, { taught, levels: taught ? suits(row) : {} });
  const tickCell = (row: SubjectRow, level: string) => {
    const on = cell(row, level) !== "all";
    const now = changes[idOf(row)];
    change(row, { taught: true, levels: { ...(now?.taught ? now.levels : {}), [level]: on } });
  };

  function add() {
    const text = tidy(name);
    const wrong = subjectProblem(text) ?? (all.some((r) => r.name.toLowerCase() === text.toLowerCase()) ? `${text} is in the list already.` : null);
    setProblem(wrong);
    if (wrong) return;
    const row: SubjectRow = { name: text, taught: true, cells: {}, lessons: [] };
    setTyped((t) => [...t, row]);
    tickRow(row, true);
    setName("");
  }

  function save(sure: boolean) {
    const lines: SubjectLine[] = all.flatMap((row) => {
      const next = changes[idOf(row)];
      return next ? [{ key: row.key, subjectId: row.subjectId, name: row.name, ...next }] : [];
    });
    run(
      async () => {
        const result = await saveSubjects(schoolId, lines, { sure, setup: setup === true });
        if (result.ok || !("ask" in result)) return result;
        setAsk(result.ask);
        dialog.current?.showModal();
        return { ok: false, message: "" };
      },
      () => {
        dialog.current?.close();
        setChanges({});
        setSaved(true);
      },
    );
  }

  const ours = all.filter((r) => r.lessons.length > 0);
  const others = all.filter((r) => r.lessons.length === 0);
  const line = (row: SubjectRow) => {
    const taught = (changes[idOf(row)] ?? row).taught;
    const some = row.lessons.length > 0 && row.lessons.length < levels.length ? levels.filter((l) => row.lessons.includes(l.id)).map((l) => l.name) : [];
    return (
      <tr key={idOf(row)} data-off={taught ? undefined : true}>
        <th scope="row">
          <label className="checkbox">
            <input type="checkbox" checked={taught} onChange={(e) => tickRow(row, e.target.checked)} />
            <span>
              {row.name}
              {some.length > 0 && <small>Lessons for {some.join(", ")}</small>}
            </span>
          </label>
        </th>
        {levels.map((l) => {
          const state = cell(row, l.id);
          return (
            <td key={l.id}>
              <input
                type="checkbox"
                aria-label={`${row.name}, ${l.name}${state === "some" ? ": some classes" : ""}`}
                checked={state === "all"}
                ref={(box) => {
                  if (box) box.indeterminate = state === "some";
                }}
                onChange={() => tickCell(row, l.id)}
              />
            </td>
          );
        })}
      </tr>
    );
  };

  return (
    <div className="sch-form">
      <div className="sch-tablewrap sch-grid">
        <table className="sch-table">
          <thead>
            <tr>
              <th scope="col">Subject</th>
              {levels.map((l) => (
                <th scope="col" key={l.id}>{l.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="sch-grid__group">
              <th scope="rowgroup" colSpan={levels.length + 1}>
                With Mindspark lessons and tests
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => ours.forEach((r) => !(changes[idOf(r)] ?? r).taught && tickRow(r, true))}>
                  Tick them all
                </button>
              </th>
            </tr>
            {ours.map(line)}
          </tbody>
          <tbody>
            <tr className="sch-grid__group">
              <th scope="rowgroup" colSpan={levels.length + 1}>
                Others you teach
                <small>Mindspark has no lessons or tests for these. They are here so your list is complete.</small>
              </th>
            </tr>
            {others.map(line)}
            <tr className="sch-grid__add">
              <td colSpan={levels.length + 1}>
                <label className="visually-hidden" htmlFor="other-subject">
                  Another subject
                </label>
                <input
                  id="other-subject"
                  className={problem ? "input is-error" : "input"}
                  list="subject-names"
                  value={name}
                  placeholder="Type a subject"
                  autoComplete="off"
                  maxLength={60}
                  aria-invalid={problem ? true : undefined}
                  aria-describedby={problem ? "other-problem" : undefined}
                  onChange={(e) => (setName(e.target.value), setProblem(null))}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    add();
                  }}
                />
                <datalist id="subject-names">
                  {suggestions.filter((s) => !all.some((r) => r.name.toLowerCase() === s.toLowerCase())).map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
                <button type="button" className="btn btn--secondary" onClick={add} disabled={!name.trim()}>
                  <Plus size={16} weight="bold" aria-hidden /> Add
                </button>
                {problem && <p id="other-problem" className="field__error" role="alert">{problem}</p>}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {levels.length === 0 && <p className="field__hint">You have no classes yet. When you add them, each one starts with the subjects you tick here.</p>}
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="tch-form__actions sch-savebar">
        <button type="button" className="btn btn--primary" disabled={pending || (Object.keys(changes).length === 0 && !(setup && count > 0))} onClick={() => save(false)}>
          {pending ? "Saving…" : setup ? "Save and go on" : "Save subjects"}
        </button>
        {saved && !pending ? (
          <span className="tch-saved" role="status">
            <CheckCircle size={18} weight="fill" aria-hidden /> Saved
          </span>
        ) : (
          <span className="field__hint">{count === 1 ? "1 subject ticked" : `${count} subjects ticked`}</span>
        )}
      </div>
      <dialog ref={dialog} className="exam-dialog tch-dialog" aria-labelledby="lose-title">
        <h2 id="lose-title">These classes would lose a subject</h2>
        <div className="tch-dialog__body">
          <ul className="sch-lose">
            {ask.slice(0, 8).map((a) => (
              <li key={a}>{a}</li>
            ))}
            {ask.length > 8 && <li>and {ask.length - 8} more</li>}
          </ul>
          <p>Their teachers stop seeing them at once. No test is deleted: if you add the subject to the class again, its tests and results come back with it.</p>
        </div>
        {error && (
          <p className="banner banner--error" role="alert">
            <Warning size={18} aria-hidden /> {error}
          </p>
        )}
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={pending}>
            Go back
          </button>
          <button type="button" className="btn btn--danger" onClick={() => save(true)} disabled={pending}>
            {pending ? "One moment…" : "Take them off"}
          </button>
        </div>
      </dialog>
    </div>
  );
}
