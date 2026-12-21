"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle, DownloadSimple, Eye, EyeSlash, LockSimple, WarningCircle } from "@phosphor-icons/react";
import { MIN_PASSWORD } from "@/lib/domain/portable/format";
import { downloadProgress } from "@/features/profile/lib/portable-client";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called once the file has been saved. */
  onDone?: () => void;
}

type State = { kind: "form" } | { kind: "working" } | { kind: "done"; fileName: string; locked: boolean } | { kind: "error"; message: string };

/** Download my progress: an optional password, then the browser saves the file. */
export function ExportDialog({ open, onClose, onDone }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [state, setState] = useState<State>({ kind: "form" });

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setPassword("");
      setShow(false);
      setState({ kind: "form" });
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (tooShort) return;
    setState({ kind: "working" });
    const result = await downloadProgress(password);
    if (result.ok) onDone?.();
    setState(result.ok ? { kind: "done", fileName: result.fileName, locked: password.length > 0 } : { kind: "error", message: result.message });
  }

  return (
    <dialog ref={ref} className="data-dialog" aria-labelledby="export-title" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      {state.kind === "done" ? (
        <div className="data-dialog__body">
          <span className="data-dialog__icon data-dialog__icon--success" aria-hidden>
            <CheckCircle size={28} weight="duotone" />
          </span>
          <h2 id="export-title" className="heading-3">
            Your progress is saved
          </h2>
          <p className="text-secondary">
            Look in your Downloads for <strong className="data-dialog__file">{state.fileName}</strong>.{" "}
            {state.locked ? "Keep the password somewhere safe: without it, nobody can open the file." : "Anyone with the file can read it, so keep it somewhere private."}
          </p>
          <div className="data-dialog__actions">
            <button type="button" className="btn btn--primary" onClick={onClose} autoFocus>
              Done
            </button>
          </div>
        </div>
      ) : (
        <form className="data-dialog__body" onSubmit={submit}>
          <span className="data-dialog__icon" aria-hidden>
            <DownloadSimple size={28} weight="duotone" />
          </span>
          <h2 id="export-title" className="heading-3">
            Download my progress
          </h2>
          <p className="text-secondary">
            One file with your answers, lessons, exam practice, Teach Me Back and study lab notes. Keep it as a backup, or bring it to Mindspark
            on another device.
          </p>
          <div className="field">
            <label className="field__label" htmlFor="export-password">
              <LockSimple size={15} aria-hidden /> Lock it with a password <span className="text-muted">(optional)</span>
            </label>
            <div className="input-group input-group--trailing">
              <input
                id="export-password"
                className={`input${tooShort ? " is-error" : ""}`}
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-describedby="export-password-hint"
                aria-invalid={tooShort}
              />
              <button type="button" className="btn btn--ghost btn--icon btn--sm input-group__trailing" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
                {show ? <EyeSlash size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            <p id="export-password-hint" className={tooShort ? "field__error" : "field__hint"}>
              {tooShort
                ? `Use at least ${MIN_PASSWORD} characters, or leave it empty.`
                : "Worth it on a shared computer. If you forget it, the file can't be opened, not even by us."}
            </p>
          </div>
          {state.kind === "error" && (
            <p role="alert" className="banner banner--error">
              <WarningCircle size={18} aria-hidden /> {state.message}
            </p>
          )}
          <div className="data-dialog__actions">
            <button type="submit" className="btn btn--primary" disabled={state.kind === "working" || tooShort}>
              <DownloadSimple size={18} aria-hidden /> {state.kind === "working" ? "Packing your progress…" : "Download"}
            </button>
            <button type="button" className="btn btn--secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
          <p className="text-xs text-muted data-dialog__note">Never in the file: your password for Mindspark or your tutor key.</p>
        </form>
      )}
    </dialog>
  );
}
