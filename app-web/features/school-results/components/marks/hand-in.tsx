"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Warning } from "@phosphor-icons/react";
import { plural } from "@/lib/domain/classes/labels";
import { gapsIn, readMark, type Gaps, type Line } from "@/lib/domain/school-results/entry";
import type { Marks, ResultPart } from "@/lib/domain/school-results/types";
import { cellId, type MarksDesk } from "../../lib/marks-desk";
import { handInSubject } from "../../server/results-actions";

interface Props {
  desk: MarksDesk | null;
  sheetId: string;
  subjectKey: string;
  subject: string;
  className: string;
  lines: Line[];
  parts: ResultPart[];
  /** The first thing on the page that has to be put right, said here instead of opening. */
  blocked: string | null;
}

/** Handing in. Every gap is asked about by name: a mark, or Abs. Nobody becomes 0 without somebody saying so. */
export function HandIn({ desk, sheetId, subjectKey, subject, className, lines, parts, blocked }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const router = useRouter();
  const [gaps, setGaps] = useState<Gaps | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, again] = useState(0);

  const marksNow = (): Record<string, Marks> =>
    Object.fromEntries(
      lines.map((l) => [
        l.id,
        Object.fromEntries(
          parts.map((p) => {
            const read = readMark(desk!.textOf(cellId(l.id, p.key)), p.max);
            return [p.key, read.ok ? read.mark : null];
          }),
        ),
      ]),
    );
  const open = () => {
    if (!desk) return;
    setError(blocked);
    if (blocked) return;
    const found = gapsIn(lines, marksNow(), parts);
    if (found.without.length === lines.length) return setError("There are no marks to hand in yet.");
    setGaps(found);
    setAgreed(false);
    dialog.current?.showModal();
  };
  const put = (studentId: string, partKey: string, text: string) => {
    desk!.type(cellId(studentId, partKey), text);
    again((n) => n + 1);
  };
  const text = (studentId: string, partKey: string) => desk?.textOf(cellId(studentId, partKey)) ?? "";
  const filled = (studentId: string, part: ResultPart) => {
    const read = readMark(text(studentId, part.key), part.max);
    return read.ok && read.mark !== null;
  };
  const allFilled = !gaps || gaps.parts.every((g) => g.missing.every((p) => filled(g.studentId, p)));

  async function send() {
    if (!desk || !gaps) return;
    setBusy(true);
    setError(null);
    try {
      if (!(await desk.outbox.flush())) {
        setError(desk.outbox.state().message ?? "Some marks haven't reached us yet. Check your connection and try again.");
        return;
      }
      if (desk.get().clashes.length > 0) {
        setError("Someone else changed a mark while you were typing. Go back and choose which is right.");
        return;
      }
      const done = await handInSubject(sheetId, subjectKey, gaps.without.map((w) => w.studentId));
      if (done.ok) {
        dialog.current?.close();
        router.refresh();
        return;
      }
      setError(done.message);
      if ("gaps" in done) {
        setGaps(done.gaps);
        setAgreed(false);
        await desk.refresh();
      }
    } catch {
      setError("That didn't reach us. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const count = gaps ? gaps.parts.reduce((n, g) => n + g.missing.length, 0) : 0;
  return (
    <>
      {error && !gaps && (
        <p className="field__error res-bar__error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn btn--primary" onClick={open} disabled={!desk}>
        Hand in
      </button>
      <dialog ref={dialog} className="exam-dialog tch-dialog res-handin" aria-labelledby={id} onClose={() => (setGaps(null), setError(null))}>
        <h2 id={id}>
          Hand in {subject} for {className}?
        </h2>
        {gaps && (
          <div className="tch-dialog__body">
            {gaps.parts.length > 0 && (
              <section>
                <h3>{count === 1 ? "One mark is missing" : `${count} marks are missing`}</h3>
                <p>Type each one, or say they were absent. Absent counts as 0 and is shown as Abs.</p>
                <ul className="res-gaps">
                  {gaps.parts.flatMap((g) =>
                    g.missing.map((p) => (
                      <li key={`${g.studentId}${p.key}`} data-done={filled(g.studentId, p) || undefined}>
                        <label htmlFor={`${id}${g.studentId}${p.key}`}>
                          <b>{g.name}</b> {p.name}, out of {p.max}
                        </label>
                        <input id={`${id}${g.studentId}${p.key}`} className="res-marks__cell" inputMode="decimal" autoComplete="off" maxLength={8} value={text(g.studentId, p.key)} aria-invalid={!readMark(text(g.studentId, p.key), p.max).ok || undefined} onChange={(e) => put(g.studentId, p.key, e.target.value)} />
                        <button type="button" className="btn btn--secondary btn--sm" aria-label={`${g.name} was absent for ${p.name}`} onClick={() => put(g.studentId, p.key, "Abs")}>
                          Absent
                        </button>
                      </li>
                    )),
                  )}
                </ul>
              </section>
            )}
            {gaps.without.length > 0 && (
              <section>
                <h3>{plural(gaps.without.length, "student has", "students have")} no mark at all</h3>
                <p className="res-names">{gaps.without.map((w) => w.name).join(", ")}</p>
                <label className="checkbox">
                  <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                  <span>
                    {gaps.without.length === 1 ? "This student doesn't" : "These students don't"} take {subject}. It won&apos;t be on {gaps.without.length === 1 ? "this" : "their"} report card.
                  </span>
                </label>
              </section>
            )}
            <p>After this the marks can&apos;t be changed, unless the class teacher or an administrator gives the subject back.</p>
          </div>
        )}
        {error && (
          <p className="banner banner--error" role="alert">
            <Warning size={18} aria-hidden /> {error}
          </p>
        )}
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={busy}>
            Go back
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void send()} disabled={busy || !allFilled || ((gaps?.without.length ?? 0) > 0 && !agreed)}>
            {busy ? "Handing in…" : "Hand in"}
          </button>
        </div>
      </dialog>
    </>
  );
}
