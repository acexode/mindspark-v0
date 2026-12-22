"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { CloudCheck, Cpu } from "@phosphor-icons/react";

/**
 * Shown before a session starts when only the local model is available, as the Study lab does for topic guides: a
 * panel has to understand a whole document, and the online model does that far better than the small one here.
 */
export function VivaModelDialog({ open, onContinue, onClose }: { open: boolean; onContinue: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="model-dialog" aria-labelledby="viva-model-title" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="model-dialog__body">
        <span className="model-dialog__icon" aria-hidden>
          <CloudCheck size={30} weight="duotone" />
        </span>
        <h2 id="viva-model-title" className="heading-3">
          Your panel is better with the online model
        </h2>
        <p className="text-secondary">
          The examiners read your whole document and press on your answers. The online model does that well. The model on this laptop is smaller, so it runs a simpler panel with
          fewer follow-ups, and its feedback is plainer.
        </p>
        <ul className="model-dialog__compare">
          <li>
            <CloudCheck size={20} aria-hidden />{" "}
            <span>
              <strong>Online model</strong> Sharper questions from your document, follow-ups on what you say, and fuller feedback.
            </span>
          </li>
          <li>
            <Cpu size={20} aria-hidden />{" "}
            <span>
              <strong>Local model</strong> Works with no internet and keeps everything on this laptop, with a simpler panel.
            </span>
          </li>
        </ul>
        <div className="model-dialog__actions">
          <Link href="/profile#tutor-key" className="btn btn--primary">
            Use the online model
          </Link>
          <button type="button" className="btn btn--secondary" onClick={onContinue}>
            Continue with the local model
          </button>
        </div>
      </div>
    </dialog>
  );
}
