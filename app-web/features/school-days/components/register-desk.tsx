"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Warning } from "@phosphor-icons/react";
import { MARK_WORDS, NEXT_MARK, tally } from "@/lib/domain/school-days/register";
import type { DayMark } from "@/lib/domain/school-days/types";
import type { RegisterDay } from "@/lib/server/school-days/register";
import { takeRegister } from "../server/register-actions";
import { RegisterCheck } from "./register-check";
import { RegisterTaken } from "./register-taken";

/** One day's register. Taken already, it opens as what was saved; changing it is a choice, never a stray tap. */
export function RegisterDesk({ register }: { register: RegisterDay }) {
  const { rows, taken, day, dayName, isToday, className } = register;
  const router = useRouter();
  const check = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(!taken);
  const [edits, setEdits] = useState<Record<string, DayMark>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const marked = rows.map((r) => ({ ...r, mark: edits[r.id] ?? r.mark }));
  const count = tally(marked.map((r) => r.mark));
  const touched = marked.some((r, i) => r.mark !== rows[i]!.mark);

  useEffect(() => {
    if (!editing || !touched) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [editing, touched]);

  const save = () =>
    start(async () => {
      setError(null);
      try {
        const marks = Object.fromEntries(marked.map((r) => [r.id, r.mark]));
        const result = await takeRegister(register.schoolId, register.classId, { day, marks, seen: taken?.at ?? null, weekend: register.weekend });
        if (!result.ok) return setError(result.message);
        check.current?.close();
        setEdits({});
        setEditing(false);
        window.scrollTo({ top: 0 });
      } catch {
        setError("That didn't reach us, so nothing is saved yet. What you marked is still here. Check your connection and save again.");
      }
    });

  if (taken && !editing) return <RegisterTaken register={register} onChange={() => setEditing(true)} />;
  return (
    <section className="reg" aria-label={`${className}, ${dayName}`}>
      <p className="reg-how">
        Everyone starts as here. Tap a name once for <b data-mark="late">late</b>, twice for <b data-mark="absent">absent</b>. A third tap puts it back.
      </p>
      <ol className="reg-list">
        {marked.map((r, i) => (
          <li key={r.id}>
            <button type="button" className="reg-row" data-mark={r.mark} aria-label={`${r.name}: ${MARK_WORDS[r.mark].toLowerCase()}`} onClick={() => setEdits({ ...edits, [r.id]: NEXT_MARK[r.mark] })}>
              <span className="reg-row__n">{i + 1}</span>
              <span className="reg-row__name">
                {r.name}
                {r.added && <small>Joined the class after the register was taken</small>}
              </span>
              <span className="reg-row__mark">{MARK_WORDS[r.mark]}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="reg-bar">
        <p className="reg-count" role="status">
          <span data-mark="absent">
            <b>{count.absent}</b> absent
          </span>
          <span data-mark="late">
            <b>{count.late}</b> late
          </span>
          <span>
            <b>{count.here}</b> here
          </span>
        </p>
        <div className="reg-bar__do">
          {taken && (
            <button type="button" className="btn btn--secondary" onClick={() => (setEdits({}), setEditing(false))}>
              Cancel
            </button>
          )}
          <button type="button" className="btn btn--primary" disabled={Boolean(taken) && !touched && !rows.some((r) => r.added)} onClick={() => (setError(null), check.current?.showModal())}>
            Done
          </button>
        </div>
      </div>
      <RegisterCheck
        ref={check}
        title={`${className}, ${dayName}`}
        marked={marked}
        weekend={register.weekend && !taken}
        recorded={!isToday}
        pending={pending}
        onSave={save}
        error={
          error && (
            <div className="banner banner--error" role="alert">
              <Warning size={18} aria-hidden />
              <span>{error}</span>
              {/open it again/i.test(error) && (
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => {
                    check.current?.close();
                    setError(null);
                    if (/saved this register|has changed/.test(error)) setEdits({});
                    router.refresh();
                  }}
                >
                  Open it again
                </button>
              )}
            </div>
          )
        }
      />
    </section>
  );
}
