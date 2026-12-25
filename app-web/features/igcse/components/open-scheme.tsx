"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { openIgcseScheme } from "@/features/igcse/server/paper-actions";

/** Opening the mark scheme of a paper not yet typed in means marking it by hand, so it is asked about first. */
export function OpenScheme({ id }: { id: string }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  const open = async () => {
    const { ok } = await openIgcseScheme(id).catch(() => ({ ok: false }));
    if (ok) router.push(`/igcse/paper/${id}/print?show=scheme` as Route);
    else setFailed(true);
  };
  return (
    <>
      <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.showModal()}>
        Open the mark scheme
      </button>
      <dialog ref={dialog} className="exam-dialog" aria-labelledby="ig-scheme-title">
        <h2 id="ig-scheme-title">Have you finished the paper?</h2>
        <p>The mark scheme shows every answer. Once you open it, you mark this paper by hand, and its marks are not kept here.</p>
        <p>To keep them, type in your answers first: you see the same working afterwards.</p>
        {failed && (
          <p className="banner banner--error" role="alert">
            That didn&apos;t go through. Try again.
          </p>
        )}
        <div className="exam-dialog__actions">
          <button type="button" className="btn btn--secondary" onClick={() => dialog.current?.close()}>
            Not yet
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void open()}>
            Open the mark scheme
          </button>
        </div>
      </dialog>
    </>
  );
}
