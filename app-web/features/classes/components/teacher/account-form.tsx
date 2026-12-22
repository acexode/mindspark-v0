"use client";

import { useActionState, useState } from "react";
import { CheckCircle } from "@phosphor-icons/react";
import { saveTeacher, type FormState } from "@/features/classes/server/teacher-actions";
import { LIMITS } from "@/lib/domain/classes/words";

const INITIAL: FormState = {};

export function AccountForm({ name, school }: { name: string; school: string }) {
  const [state, action, pending] = useActionState(saveTeacher, INITIAL);
  const [draft, setDraft] = useState({ name, school });
  return (
    <form action={action} className="tch-form">
      <div className="field">
        <label className="field__label" htmlFor="teacher-name">
          Your name
        </label>
        <input id="teacher-name" name="name" className="input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} maxLength={LIMITS.teacherName} autoComplete="name" />
        <p className="field__hint">Shown to students before they join, and on their class page.</p>
      </div>
      <div className="field">
        <label className="field__label" htmlFor="teacher-school">
          School (optional)
        </label>
        <input id="teacher-school" name="school" className="input" value={draft.school} onChange={(e) => setDraft({ ...draft, school: e.target.value })} maxLength={LIMITS.school} autoComplete="organization" />
        <p className="field__hint">Also printed at the top of your results.</p>
      </div>
      {state.error && (
        <p className="field__error" role="alert">
          {state.error}
        </p>
      )}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </button>
        {state.saved && !pending && (
          <span className="tch-saved" role="status">
            <CheckCircle size={18} weight="fill" aria-hidden /> Saved
          </span>
        )}
      </div>
    </form>
  );
}
