"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CaretLeft, CaretRight, Check } from "@phosphor-icons/react";
import { ratingSections } from "@/lib/domain/school-results/scheme";
import { COMMENT_MAX, hasComment, isRated } from "@/lib/domain/school-results/progress";
import { RATING_MAX, type CardNotes, type GradeBand, type ResultScheme } from "@/lib/domain/school-results/types";
import { commentProblem, noteId, toSend, usedComments, withNote, type NoteValue } from "../../lib/notes-desk";
import { Outbox } from "../../lib/outbox";
import { useLeaving } from "../../lib/use-leaving";
import { sendNotes } from "../../server/results-actions";
import { SaveStatus } from "../save-status";
import { SameForMany } from "./same-for-many";

export interface NotesStudent {
  id: string;
  name: string;
  /** Null until they have a mark. */
  average: number | null;
  /** "3rd of 30", when the school uses places. */
  place: string | null;
  subjects: Array<{ name: string; total: number; grade: string }>;
  notes: CardNotes;
}
interface Props {
  sheetId: string;
  /** The class teacher rates and comments; an administrator adds the head's comment, and sees what the class teacher wrote. */
  mode: "class" | "head";
  ratings: ResultScheme["ratings"];
  ratingGroups?: ResultScheme["ratingGroups"];
  bands: GradeBand[];
  students: NotesStudent[];
  /** Why the class teacher's part can't be changed now. */
  closed: string | null;
}

const RATES = Array.from({ length: RATING_MAX }, (_, i) => i + 1);

/** One student at a time, with their marks beside the box: a comment is worth writing only about somebody. */
export function StudentNotes({ sheetId, mode, ratings, ratingGroups, bands, students, closed }: Props) {
  const [notes, setNotes] = useState<Record<string, CardNotes>>(() => Object.fromEntries(students.map((s) => [s.id, s.notes])));
  const field = mode === "head" ? "headComment" : "teacherComment";
  const isDone = (id: string) => (mode === "head" ? Boolean(notes[id]?.headComment) : hasComment(notes[id]) && isRated(notes[id], { ratings }));
  const [index, setIndex] = useState(() => Math.max(0, students.findIndex((s) => (mode === "head" ? !s.notes.headComment : !hasComment(s.notes) || !isRated(s.notes, { ratings })))));
  const [outbox] = useState(() => new Outbox<NoteValue>({ send: async (batch) => {
    const answer = await sendNotes(sheetId, toSend(batch));
    return answer.ok ? { ok: true } : { ok: false, stop: answer.closed, message: answer.message };
  } }));
  const sending = useSyncExternalStore(outbox.subscribe, outbox.state, outbox.state);
  useLeaving(outbox, sending.pending > 0);
  const uid = useId();
  const box = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const student = students[index]!;
  const own = notes[student.id] ?? {};
  const text = own[field] ?? "";
  const problem = commentProblem(text);
  const wrong = Object.values(notes).filter((n) => commentProblem(n[field] ?? "")).length;
  const again = useMemo(() => usedComments(Object.entries(notes).map(([id, n]) => (id === student.id ? "" : n[field])), text), [notes, field, student.id, text]);
  useEffect(() => {
    // Only the list itself moves; scrollIntoView would drag the page with it.
    const line = list.current?.children[index] as HTMLElement | undefined;
    if (list.current && line) list.current.scrollTop = line.offsetTop - list.current.clientHeight / 2;
  }, [index]);

  const put = (studentId: string, what: string, value: NoteValue) => {
    setNotes((all) => ({ ...all, [studentId]: withNote(all[studentId] ?? {}, what, value) }));
    if (typeof value === "string" && commentProblem(value)) outbox.drop(noteId(studentId, what));
    else outbox.put(noteId(studentId, what), value);
  };
  const show = (next: number) => {
    if (next < 0 || next >= students.length) return;
    setIndex(next);
    if (mode === "head" || ratings.length === 0) box.current?.focus({ preventScroll: true });
  };
  const done = students.filter((s) => isDone(s.id)).length;

  return (
    <div className="res-notes">
      <nav className="res-notes__list" aria-label="Students">
        <p>
          {done} of {students.length} done
        </p>
        <ol ref={list}>
          {students.map((s, i) => (
            <li key={s.id}>
              <button type="button" aria-current={i === index || undefined} onClick={() => show(i)}>
                <span>{s.name}</span>
                {isDone(s.id) && <Check size={16} weight="bold" aria-label="done" />}
              </button>
            </li>
          ))}
        </ol>
      </nav>
      <div className="res-notes__one">
        <header>
          <div>
            <h2>{student.name}</h2>
            <p>
              {student.average === null ? "No marks yet" : `Average ${student.average}`}
              {student.place && `, ${student.place}`}
            </p>
          </div>
          <div className="res-notes__step">
            <button type="button" className="btn btn--secondary btn--icon" aria-label="The student before" disabled={index === 0} onClick={() => show(index - 1)}>
              <CaretLeft size={18} weight="bold" aria-hidden />
            </button>
            <span className="num">
              {index + 1} of {students.length}
            </span>
            <button type="button" className="btn btn--secondary btn--icon" aria-label="The next student" disabled={index === students.length - 1} onClick={() => show(index + 1)}>
              <CaretRight size={18} weight="bold" aria-hidden />
            </button>
          </div>
        </header>
        {student.subjects.length > 0 && (
          <ul className="res-notes__marks" aria-label="Marks so far">
            {student.subjects.map((s) => (
              <li key={s.name}>
                <span>{s.name}</span> <b className="num">{s.total}</b> <i>{s.grade}</i>
              </li>
            ))}
          </ul>
        )}
        {mode === "class" && ratings.length > 0 && (
          <fieldset className="res-rate" disabled={closed !== null} key={student.id}>
            <legend>
              {ratingGroups?.length ? "Ratings" : "Conduct"} <span>1 is poor, {RATING_MAX} is excellent</span>
            </legend>
            {ratingSections(ratings, ratingGroups).map((section) => (
              <div className="res-rate__part" key={section.key}>
                <div className="res-rate__all">
                  <span>{section.name ? <b>{section.name}</b> : null} All the same</span>
                  <div>
                    {RATES.map((n) => (
                      <button key={n} type="button" aria-label={section.name ? `Rate all of ${section.name} ${n}` : `Rate everything ${n}`} onClick={() => section.ratings.forEach((r) => put(student.id, `r:${r.key}`, n))}>
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                {section.ratings.map((r) => (
                  <div className="res-rate__line" key={r.key} role="radiogroup" aria-label={r.name}>
                    <span>{r.name}</span>
                    <div>
                      {RATES.map((n) => (
                        <label key={n}>
                          <input type="radio" name={`${uid}${student.id}${r.key}`} value={n} checked={own.ratings?.[r.key] === n} onChange={() => put(student.id, `r:${r.key}`, n)} />
                          <span>{n}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </fieldset>
        )}
        {mode === "head" && (
          <div className="res-notes__said">
            <h3>What the class teacher wrote</h3>
            <p data-empty={!own.teacherComment || undefined}>{own.teacherComment || "Nothing yet."}</p>
          </div>
        )}
        <div className="field">
          <label className="field__label" htmlFor={`${uid}c`}>
            {mode === "head" ? "Your comment, as head of the school" : "Your comment"}
          </label>
          <textarea id={`${uid}c`} ref={box} className={problem ? "input is-error" : "input"} rows={3} value={text} disabled={mode === "class" && closed !== null} aria-invalid={problem ? true : undefined} aria-describedby={`${uid}h`} onChange={(e) => put(student.id, field, e.target.value)} />
          {problem ? (
            <p className="field__error" id={`${uid}h`} role="alert">
              {problem}
            </p>
          ) : (
            <p className="field__hint" id={`${uid}h`}>
              It is printed on the report card for the student and their parents. {text.length > COMMENT_MAX - 60 && `${COMMENT_MAX - text.length} characters left.`}
            </p>
          )}
        </div>
        {again.length > 0 && !text && !(mode === "class" && closed) && (
          <div className="res-again">
            <p>Used in this class already</p>
            {again.map((a) => (
              <button key={a} type="button" onClick={() => (put(student.id, field, a), box.current?.focus())}>
                {a}
              </button>
            ))}
          </div>
        )}
        {sending.status === "stopped" && sending.pending > 0 && (
          <p className="banner banner--error" role="alert">
            {sending.message} What you wrote since is still on this page: copy it before you leave.
          </p>
        )}
        <div className="res-notes__end">
          {closed && mode === "class" ? <p className="res-status">{closed}</p> : <SaveStatus outbox={sending} thing="change" wrong={wrong} onRetry={outbox.retry} />}
          {index < students.length - 1 && (
            <button type="button" className={mode === "head" ? "btn btn--secondary" : "btn btn--primary"} onClick={() => show(index + 1)}>
              Next student
            </button>
          )}
        </div>
        {mode === "head" && <SameForMany bands={bands} students={students.map((s) => ({ id: s.id, average: s.average, written: Boolean(notes[s.id]?.headComment) }))} onAdd={(ids, comment) => ids.forEach((id) => put(id, "headComment", comment))} />}
      </div>
    </div>
  );
}
