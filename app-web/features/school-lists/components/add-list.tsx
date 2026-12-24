"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { FileArrowUp, Warning } from "@phosphor-icons/react";
import { parseGrid } from "@/lib/domain/school-lists/grid";
import type { OnList } from "@/lib/domain/school-lists/read-list";
import type { ClassChoice } from "@/lib/server/school-lists/list";
import { addToList } from "../server/list-actions";
import { newDraft, rowsOf, type Draft } from "../lib/list-draft";
import { readListFile } from "../lib/read-file";
import { CheckList } from "./check-list";

interface Props {
  schoolId: string;
  classes: ClassChoice[];
  already: OnList[];
}

const LOST = "That didn't reach us, so nobody was added. Check your connection and try again.";

/** A class list from paste or file, looked over, then added. Until the last button nothing leaves this computer. */
export function AddList({ schoolId, classes, already }: Props) {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const names = useMemo(() => new Map(classes.map((c) => [c.id, c.name])), [classes]);
  const read = useMemo(() => (draft ? rowsOf(draft, classes, already, (id) => names.get(id) ?? "another class") : null), [draft, classes, already, names]);

  const open = (grid: Draft["grid"]) => {
    const next = newDraft(grid);
    if (rowsOf(next, classes, already, () => "").rows.length === 0) return setError("We couldn't find any names in that. Copy the rows with the names in them and paste again.");
    setError(null);
    setDraft(next);
    window.scrollTo({ top: 0 });
  };
  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    const result = await readListFile(file);
    if (result.ok) open(result.grid);
    else setError(result.message);
  };
  const add = () =>
    start(async () => {
      const rows = read!.rows.filter((r) => r.on).map((r) => ({ name: r.name, classId: r.classId!, admissionNo: r.admissionNo }));
      const result = await addToList(schoolId, rows).catch(() => ({ ok: false as const, message: LOST }));
      if (!result.ok) return setError(result.message);
      setError(null);
      setAdded(rows.length);
    });

  if (added !== null) {
    return (
      <section className="sl-done" aria-labelledby="added-title">
        <h2 id="added-title">{added === 1 ? "1 student is on your list" : `${added} students are on your list`}</h2>
        <p>They can&apos;t log in yet. Next, make their log-ins and print a slip for each one.</p>
        <div className="sl-actions">
          <Link className="btn btn--primary" href={`/school/${schoolId}/students/slips`}>
            Make log-ins
          </Link>
          <Link className="btn btn--secondary" href={`/school/${schoolId}/students`}>
            See the list
          </Link>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => {
              setAdded(null);
              setDraft(null);
              setText("");
            }}
          >
            Add another list
          </button>
        </div>
      </section>
    );
  }

  const failure = error && (
    <p className="banner banner--error" role="alert" id="add-error">
      <Warning size={20} aria-hidden /> {error}
    </p>
  );

  if (draft && read) {
    return (
      <>
        {failure}
        <CheckList draft={draft} read={read} classes={classes} change={setDraft} back={() => setDraft(null)} add={add} pending={pending} />
      </>
    );
  }

  return (
    <div className="sl-paste">
      <div className="sl-paste__main">
        {failure}
        <div className="field">
          <label className="field__label" htmlFor="list-text">
            Paste your list
          </label>
          <textarea
            id="list-text"
            className="input sl-paste__box"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            aria-describedby={error ? "add-error list-hint" : "list-hint"}
            placeholder={`Obi Ada\t${classes[0]?.name ?? ""}\t014\nBello Musa\t${classes[0]?.name ?? ""}\t015`}
          />
          <p className="field__hint" id="list-hint">
            Select the rows in your spreadsheet, copy, and paste them here. Headings, numbering and extra columns are fine.
          </p>
        </div>
        <div className="sl-actions">
          <button type="button" className="btn btn--primary" disabled={!text.trim()} onClick={() => open(parseGrid(text))}>
            Read the list
          </button>
          <label className="btn btn--secondary sl-file">
            <FileArrowUp size={18} aria-hidden /> Choose a file
            <input
              type="file"
              accept=".csv,.txt,.tsv,.xlsx,text/csv"
              onChange={(e) => {
                void pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <span className="sl-quiet">Excel (.xlsx) or CSV</span>
        </div>
      </div>
      <aside className="sl-paste__aside" aria-label="What we need">
        <h2>What we need</h2>
        <dl>
          <div>
            <dt>Name</dt>
            <dd>In one column, or surname and first name apart.</dd>
          </div>
          <div>
            <dt>Class</dt>
            <dd>However you write it. We match it to your classes.</dd>
          </div>
          <div>
            <dt>Admission number</dt>
            <dd>Only if your school uses them.</dd>
          </div>
        </dl>
        <p>Dates of birth, phone numbers and addresses are left out. The list is read on this computer, and you see everything before anyone is added.</p>
      </aside>
    </div>
  );
}
