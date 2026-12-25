"use client";

import { useActionState } from "react";
import { Warning } from "@phosphor-icons/react";
import { acceptCode, type AcceptState } from "@/features/family/server/parent-actions";
import { ConsentTick } from "./consent-tick";

const INITIAL: AcceptState = {};

/** The last step of a code: say yes. Nothing is linked before this. */
export function AcceptForm({ code, name, consent }: { code: string; name: string; consent: boolean }) {
  const [state, action, pending] = useActionState(acceptCode, INITIAL);
  return (
    <form action={action} className="fam-form" noValidate>
      <input type="hidden" name="code" value={code} />
      {state.error && (
        <p className="banner banner--error" role="alert">
          <Warning size={20} aria-hidden /> {state.error}
        </p>
      )}
      {consent && <ConsentTick name={name} error={state.tick} />}
      <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={pending}>
        {pending ? "Linking…" : `Link me to ${name}`}
      </button>
    </form>
  );
}
