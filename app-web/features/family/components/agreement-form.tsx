"use client";

import { useActionState } from "react";
import { agreeFor, type AcceptState } from "@/features/family/server/parent-actions";
import { ConsentTick } from "./consent-tick";

const INITIAL: AcceptState = {};

export function AgreementForm({ childId, name }: { childId: string; name: string }) {
  const [state, action, pending] = useActionState(agreeFor, INITIAL);
  return (
    <form action={action} className="fam-form" noValidate>
      <input type="hidden" name="child" value={childId} />
      <ConsentTick name={name} error={state.tick ?? state.error} />
      <button type="submit" className="btn btn--primary" disabled={pending}>
        {pending ? "Saving…" : "Agree"}
      </button>
    </form>
  );
}
