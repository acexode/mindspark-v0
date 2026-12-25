"use client";

import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { inviteStaff, type MadeInvite } from "@/features/schools/server/staff-actions";
import { LIMITS } from "@/lib/domain/classes/words";
import type { FreeWork } from "@/lib/domain/schools/work";
import { FormError } from "./school-sign-up-form";
import { InviteCard } from "./invite-card";
import { workId, WorkPicker } from "./work-picker";

interface Props {
  schoolId: string;
  school: string;
  work: FreeWork[];
  /** Classes with no class teacher. */
  leaderless: Array<{ id: string; name: string }>;
}

/** Who they are and, if it is known, what they will teach, so their classes are there when they join. */
export function InviteForm({ schoolId, school, work, leaderless }: Props) {
  const [name, setName] = useState("");
  const [admin, setAdmin] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [own, setOwn] = useState("");
  const [made, setMade] = useState<MadeInvite | null>(null);
  const { pending, error, run } = useAction();

  if (made) {
    return (
      <InviteCard invite={made} school={school}>
        <button type="button" className="btn btn--secondary" onClick={() => (setMade(null), setName(""), setAdmin(false), setChosen([]), setOwn(""))}>
          Invite someone else
        </button>
        <Link className="btn btn--ghost" href={`/school/${schoolId}/staff`}>
          Back to staff
        </Link>
      </InviteCard>
    );
  }

  const send = async () => {
    const teaches = work.filter((w) => chosen.includes(workId(w))).map(({ classId, subjectKey }) => ({ classId, subjectKey }));
    const result = await inviteStaff(schoolId, { name, admin, teaches, ...(own ? { classTeacherOf: own } : {}) });
    if (result.ok) setMade(result.invite);
    return result;
  };
  return (
    <form
      className="sch-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        run(send);
      }}
    >
      <FormError>{error ?? undefined}</FormError>
      <div className="field sch-form__short">
        <label className="field__label" htmlFor="staff-name">
          Their name
        </label>
        <input id="staff-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={LIMITS.teacherName} autoComplete="off" aria-describedby="staff-name-hint" />
        <p className="field__hint" id="staff-name-hint">
          As students know them: Mrs Adeyemi, Mr Bello. They can change it when they join.
        </p>
      </div>
      <fieldset className="tch-form__set sch-roles">
        <legend className="field__label">What can they do?</legend>
        {[
          { value: false, title: "Teacher", hint: "Sees only the classes you give them." },
          { value: true, title: "Administrator", hint: "Sees everything you do: every class, student and member of staff. Can teach too." },
        ].map((r) => (
          <label key={r.title} className="sch-role">
            <input type="radio" name="staff-role" checked={admin === r.value} onChange={() => setAdmin(r.value)} />
            <span>
              <b>{r.title}</b>
              {r.hint}
            </span>
          </label>
        ))}
      </fieldset>
      {(work.length > 0 || leaderless.length > 0) && (
        <details className="sch-more">
          <summary>
            Choose their classes now
            <span>Optional. You can do it any time after they join.</span>
          </summary>
          {leaderless.length > 0 && (
            <div className="field sch-form__short">
              <label className="field__label" htmlFor="staff-own">
                Class teacher of
              </label>
              <select id="staff-own" className="select" value={own} onChange={(e) => setOwn(e.target.value)}>
                <option value="">No class</option>
                {leaderless.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {work.length > 0 && (
            <>
              <p className="sch-more__say">Teaches. Only subjects nobody has yet are listed.</p>
              <WorkPicker work={work} chosen={chosen} onChange={setChosen} />
            </>
          )}
        </details>
      )}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending || !name.trim()}>
          {pending ? "Making it…" : "Make the invitation"}
        </button>
        <Link className="btn btn--ghost" href={`/school/${schoolId}/staff`}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
