"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { CloudCheck, Cpu } from "@phosphor-icons/react";

interface Props {
  open: boolean;
  onContinue: () => void;
  onClose: () => void;
}

/**
 * Shown before a topic guide is written when only the local model is available. A guide from a topic leans on what the
 * model knows, and the online model knows far more than the small one on a laptop, so the student is told before they wait.
 */
export function OnlineModelDialog({ open, onContinue, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="model-dialog" aria-labelledby="model-dialog-title" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="model-dialog__body">
        <span className="model-dialog__icon" aria-hidden>
          <CloudCheck size={30} weight="duotone" />
        </span>
        <h2 id="model-dialog-title" className="heading-3">
          Get a better study guide with the online model
        </h2>
        <p className="text-secondary">
          With no notes to read from, Mindspark writes the guide from what the model knows. The online model knows much more, so its guides are more accurate and go deeper. The model on this laptop
          is smaller: it can miss details or keep things simple.
        </p>
        <ul className="model-dialog__compare">
          <li>
            <CloudCheck size={20} aria-hidden /> <span><strong>Online model</strong> Fuller, more accurate guides and better questions. Takes your free key from your profile.</span>
          </li>
          <li>
            <Cpu size={20} aria-hidden /> <span><strong>Local model</strong> Works with no internet and keeps everything on this laptop, but with simpler results.</span>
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
