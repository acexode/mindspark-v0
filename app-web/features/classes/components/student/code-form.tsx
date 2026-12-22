"use client";

import { useActionState, useState } from "react";
import { findClass, type JoinState } from "@/features/classes/server/student-actions";

/** Six characters in two groups, as they are on the board. The space is put in as you type. */
const spaced = (raw: string) => {
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  return code.length > 3 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
};

export function CodeForm({ error, code = "" }: { error?: string; code?: string }) {
  const [state, action, pending] = useActionState(findClass, { error, code } as JoinState);
  const [value, setValue] = useState(spaced(code));
  return (
    <form action={action} className="cls-code">
      <label htmlFor="class-code">Class code</label>
      <div>
        <input id="class-code" name="code" value={value} onChange={(e) => setValue(spaced(e.target.value))} placeholder="KHM 4R7" autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={Boolean(state.error)} aria-describedby={state.error ? "class-code-error" : undefined} />
        <button type="submit" className="btn btn--primary btn--lg" disabled={pending}>
          {pending ? "Looking…" : "Find my class"}
        </button>
      </div>
      {state.error && (
        <p id="class-code-error" className="field__error" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}
