"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { joinClass, type JoinState } from "@/features/classes/server/student-actions";
import { LIMITS } from "@/lib/domain/classes/words";

interface Props {
  code: string;
  name: string;
  teacher: string;
}

/** The last step: the name to join with, and a clear yes. */
export function JoinForm({ code, name, teacher }: Props) {
  const [state, action, pending] = useActionState(joinClass, {} as JoinState);
  const [draft, setDraft] = useState(name);
  const [agreed, setAgreed] = useState(false);
  return (
    <form action={action} className="cls-join__form">
      <input type="hidden" name="code" value={code} />
      <div className="field">
        <label className="field__label" htmlFor="join-name">
          Your name in this class
        </label>
        <input id="join-name" name="name" className="input" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={LIMITS.studentName} autoComplete="name" aria-describedby="join-name-hint" />
        <p className="field__hint" id="join-name-hint">
          Use the name in {teacher}&apos;s register, first name and surname, so your marks go to the right person.
        </p>
      </div>
      <label className="checkbox">
        <input type="checkbox" name="agree" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>I agree that {teacher} can see this name and my results in this class&apos;s tests.</span>
      </label>
      {state.error && (
        <p className="field__error" role="alert">
          {state.error}
        </p>
      )}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary btn--lg" disabled={pending}>
          {pending ? "Joining…" : "Join this class"}
        </button>
        <Link href="/classes" className="btn btn--ghost btn--lg">
          Not my class
        </Link>
      </div>
    </form>
  );
}
