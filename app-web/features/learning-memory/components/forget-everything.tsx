"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eraser } from "@phosphor-icons/react";
import { forgetEverythingAction } from "@/features/learning-memory/server/actions";

/**
 * The one destructive control on the page, kept apart at the bottom and behind a confirm step that says exactly
 * what goes and what stays. The dialog opens with "Keep it" focused, so Enter never wipes memory by accident.
 */
export function ForgetEverything({ count }: { count: number }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function open() {
    setError("");
    dialog.current?.showModal();
    keep.current?.focus();
  }

  function forget() {
    startTransition(async () => {
      const result = await forgetEverythingAction({ confirm: "forget" });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      dialog.current?.close();
      router.refresh();
    });
  }

  return (
    <section className="mem-forget" aria-labelledby="mem-forget-title">
      <div>
        <h2 id="mem-forget-title">Start afresh</h2>
        <p>Clear everything on this page. Your marks, mastery and progress are not touched.</p>
      </div>
      <button type="button" className="btn btn--secondary mem-forget__open" onClick={open} disabled={count === 0}>
        <Eraser size={18} aria-hidden /> Forget everything
      </button>

      <dialog ref={dialog} className="model-dialog mem-dialog" aria-labelledby="mem-dialog-title" aria-describedby="mem-dialog-desc" onClick={(e) => e.target === dialog.current && dialog.current?.close()}>
        <div className="model-dialog__body">
          <span className="mem-dialog__icon" aria-hidden>
            <Eraser size={28} weight="duotone" />
          </span>
          <h2 id="mem-dialog-title" className="heading-3">
            Forget everything Mindspark remembers?
          </h2>
          <div id="mem-dialog-desc" className="mem-dialog__lists">
            <div>
              <h3>Cleared</h3>
              <ul>
                <li>Your goals and how you like to learn</li>
                <li>What you found hard, what helped, and last session</li>
                <li>Mistake patterns and points still to explain</li>
              </ul>
            </div>
            <div>
              <h3>Kept</h3>
              <ul>
                <li>Your marks, mastery and XP</li>
                <li>Your mistakes notebook and study plan</li>
                <li>Your progress report</li>
              </ul>
            </div>
          </div>
          <p className="text-secondary mem-dialog__after">This cannot be undone. Mindspark starts remembering again from your next session.</p>
          <p className="field__error" role="alert">
            {error}
          </p>
          <div className="model-dialog__actions">
            <button type="button" className="btn btn--danger" onClick={forget} disabled={pending}>
              {pending ? "Forgetting…" : "Yes, forget everything"}
            </button>
            <button ref={keep} type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()}>
              Keep it
            </button>
          </div>
        </div>
      </dialog>
    </section>
  );
}
