"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Warning } from "@phosphor-icons/react";
import { useAction } from "@/features/classes/components/teacher/use-action";
import type { ActionResult } from "@/features/schools/server/school-actions";

export interface Person {
  id: string;
  name: string;
}

interface Props {
  label: string;
  people: Person[];
  now: string | null;
  /** The words for nobody. */
  empty: string;
  /** What changing from one person to another means. Not asked when nobody has it yet. */
  ask: (from: Person, to: Person | null) => { title: string; body: ReactNode };
  save: (staffId: string | null) => Promise<ActionResult>;
}

/** Chooses who does something. Taking it from someone asks first, since they lose it at once. */
export function PersonSelect({ label, people, now, empty, ask, save }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [wanted, setWanted] = useState<string | null>(null);
  const { pending, error, run } = useAction();
  const from = people.find((p) => p.id === now) ?? null;
  const to = people.find((p) => p.id === wanted) ?? null;
  const question = from ? ask(from, to) : null;

  function choose(next: string) {
    setWanted(next || null);
    if (from) dialog.current?.showModal();
    else run(() => save(next || null));
  }
  return (
    <>
      <select className="select" aria-label={label} value={pending ? (wanted ?? "") : (now ?? "")} data-empty={now ? undefined : true} disabled={pending} onChange={(e) => choose(e.target.value)}>
        <option value="">{empty}</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      {error && !dialog.current?.open && <p className="field__error" role="alert">{error}</p>}
      {question && (
        <dialog ref={dialog} className="exam-dialog tch-dialog" aria-labelledby={id}>
          <h2 id={id}>{question.title}</h2>
          <div className="tch-dialog__body">{question.body}</div>
          {error && (
            <p className="banner banner--error" role="alert">
              <Warning size={18} aria-hidden /> {error}
            </p>
          )}
          <div className="exam-dialog__actions">
            <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={pending}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" disabled={pending} onClick={() => run(() => save(wanted), () => dialog.current?.close())}>
              {pending ? "One moment…" : to ? `Give it to ${to.name}` : "Leave it with nobody"}
            </button>
          </div>
        </dialog>
      )}
    </>
  );
}
