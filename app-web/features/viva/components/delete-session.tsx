"use client";

import { useState, useTransition } from "react";
import { Trash } from "@phosphor-icons/react";
import { deleteViva } from "@/features/viva/server/actions";

/** Deleting is for good (there is no bin), so it asks once more in place before it goes. */
export function DeleteSession({ id, title }: { id: string; title: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  if (!asking) {
    return (
      <button type="button" className="btn btn--ghost btn--sm viva-delete" onClick={() => setAsking(true)} aria-label={`Delete “${title}”`}>
        <Trash size={16} aria-hidden />
      </button>
    );
  }
  return (
    <span className="viva-delete__confirm" role="group" aria-label={`Delete “${title}” for good?`}>
      <span className="text-xs">Delete for good?</span>
      <button type="button" className="btn btn--danger btn--sm" disabled={pending} onClick={() => start(() => deleteViva(id))}>
        {pending ? "Deleting…" : "Delete"}
      </button>
      <button type="button" className="btn btn--ghost btn--sm" onClick={() => setAsking(false)} autoFocus>
        Keep
      </button>
    </span>
  );
}
