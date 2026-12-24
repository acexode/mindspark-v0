"use client";

import { useId, useRef, useState } from "react";
import { Warning } from "@phosphor-icons/react";
import { ConfirmButton } from "@/features/classes/components/teacher/confirm-button";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { endAccess, giveClasses, setAdmin } from "@/features/schools/server/staff-actions";
import { plural } from "@/lib/domain/classes/labels";
import type { FreeWork } from "@/lib/domain/schools/work";
import type { Person } from "./person-select";
import { workId, WorkPicker } from "./work-picker";

interface Them {
  schoolId: string;
  person: Person;
  /** The administrator reading this page is looking at themselves. */
  self: boolean;
}

export function AdminSwitch({ schoolId, person, self, admin }: Them & { admin: boolean }) {
  return admin ? (
    <ConfirmButton
      action={() => setAdmin(schoolId, person.id, false)}
      title={self ? "Stop being an administrator?" : `Stop ${person.name} being an administrator?`}
      body={<p>{self ? "You lose these pages at once, and only another administrator can give them back. You keep the classes you teach." : `${person.name} loses the school's pages at once and keeps the classes they teach. Invitations they sent that nobody has used stop working.`}</p>}
      confirm="Yes, stop"
      danger
    >
      Stop being an administrator
    </ConfirmButton>
  ) : (
    <ConfirmButton action={() => setAdmin(schoolId, person.id, true)} title={`Make ${person.name} an administrator?`} body={<p>They will see everything you do: every class, student and member of staff. They will also be able to end anyone&apos;s access, yours included.</p>} confirm="Make them an administrator">
      Make an administrator
    </ConfirmButton>
  );
}

export function GiveClasses({ schoolId, person, work }: Omit<Them, "self"> & { work: FreeWork[] }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const { pending, error, run } = useAction();
  const wanted = work.filter((w) => chosen.includes(workId(w))).map(({ classId, subjectKey }) => ({ classId, subjectKey }));
  return (
    <details className="sch-more">
      <summary>
        Give {person.name} more classes
        <span>Subjects nobody teaches yet. To move one from another teacher, open the class.</span>
      </summary>
      <WorkPicker work={work} chosen={chosen} onChange={setChosen} />
      {error && <p className="field__error" role="alert">{error}</p>}
      <div className="tch-form__actions">
        <button type="button" className="btn btn--primary" disabled={pending || wanted.length === 0} onClick={() => run(() => giveClasses(schoolId, person.id, wanted), () => setChosen([]))}>
          {pending ? "Saving…" : wanted.length > 0 ? `Give them ${plural(wanted.length, "subject")}` : "Give them"}
        </button>
      </div>
    </details>
  );
}

/** Ends someone's access, after asking who takes over what they did. */
export function EndAccess({ schoolId, person, self, others, jobs }: Them & { others: Person[]; jobs: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [next, setNext] = useState("");
  const { pending, error, run } = useAction();
  return (
    <>
      <button type="button" className="btn btn--secondary btn--sm tch-danger" onClick={() => dialog.current?.showModal()}>
        {self ? "Leave the school" : "End their access"}
      </button>
      <dialog ref={dialog} className="exam-dialog tch-dialog" aria-labelledby={id}>
        <h2 id={id}>{self ? "Leave the school?" : `End ${person.name}'s access?`}</h2>
        <div className="tch-dialog__body">
          <p>{self ? "You stop seeing the school, its classes and its students at once. Your own account stays." : `${person.name} stops seeing the school, its classes and its students at once. Their own account stays, without the school in it.`}</p>
          <p>Every test and result stays with the school.</p>
        </div>
        {jobs > 0 && (
          <div className="field sch-handto">
            <label className="field__label" htmlFor={`${id}-to`}>
              Who takes over what {self ? "you" : "they"} teach?
            </label>
            <select id={`${id}-to`} className="select" value={next} onChange={(e) => setNext(e.target.value)}>
              <option value="">Nobody yet. I&apos;ll choose later</option>
              {others.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </div>
        )}
        {error && (
          <p className="banner banner--error" role="alert">
            <Warning size={18} aria-hidden /> {error}
          </p>
        )}
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="btn btn--danger" disabled={pending} onClick={() => run(() => endAccess(schoolId, person.id, next || null))}>
            {pending ? "One moment…" : self ? "Leave" : "End their access"}
          </button>
        </div>
      </dialog>
    </>
  );
}
