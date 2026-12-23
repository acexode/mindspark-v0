"use client";

import { useId, useRef, type ReactNode } from "react";
import { Warning } from "@phosphor-icons/react";
import type { ActionResult } from "@/features/classes/server/teacher-actions";
import { useAction } from "./use-action";

interface Props {
  action: () => Promise<ActionResult | void>;
  /** On the button that opens the question. */
  children: ReactNode;
  className?: string;
  /** Read out in place of the visible words when they need the name of what they act on. */
  label?: string;
  title: string;
  body: ReactNode;
  confirm: string;
  danger?: boolean;
}

/** A button that asks first, saying exactly what will happen. */
export function ConfirmButton({ action, children, className = "btn btn--secondary btn--sm", label, title, body, confirm, danger }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { pending, error, run } = useAction();
  return (
    <>
      <button type="button" className={className} aria-label={label} onClick={() => dialog.current?.showModal()}>
        {children}
      </button>
      <dialog ref={dialog} className="exam-dialog tch-dialog" aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        <div className="tch-dialog__body">{body}</div>
        {error && (
          <p className="banner banner--error" role="alert">
            <Warning size={18} aria-hidden /> {error}
          </p>
        )}
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()} disabled={pending}>
            Cancel
          </button>
          <button type="button" className={danger ? "btn btn--danger" : "btn btn--primary"} disabled={pending} onClick={() => run(action, () => dialog.current?.close())}>
            {pending ? "One moment…" : confirm}
          </button>
        </div>
      </dialog>
    </>
  );
}
