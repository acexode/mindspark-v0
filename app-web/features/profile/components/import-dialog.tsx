"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowsClockwise, CheckCircle, FileX, LockKey, UploadSimple, WarningCircle } from "@phosphor-icons/react";
import type { PreviewView } from "@/lib/domain/portable/restore-plan";
import { confirmFile, previewFile, type ClientProblem } from "@/features/profile/lib/portable-client";
import { ImportPreview } from "./import-preview";

interface Props {
  /** The chosen file; the dialog is open while there is one. */
  file: File | null;
  onClose: () => void;
  onChooseAnother: () => void;
  /**
   * Set where an import replaces what the student is doing (onboarding): once the file is in, the dialog offers only
   * "Go to Home", and this runs first (to clear the wizard's draft).
   */
  onImported?: () => void;
  /** Where to go once it is in, when that is not Home: the joining link of a class or room. */
  startAt?: string;
}

type State =
  | { kind: "reading" }
  | { kind: "password"; error: string | null }
  | { kind: "preview"; preview: PreviewView; error: string | null }
  | { kind: "bringing"; preview: PreviewView }
  | { kind: "done"; answers: number }
  | { kind: "problem"; problem: ClientProblem; message: string };

const TITLES: Partial<Record<ClientProblem, string>> = {
  newer: "This file is from a newer Mindspark",
  "not-mindspark": "That isn't a progress file",
  corrupt: "This file can't be read",
  "too-big": "That file is too big",
  invalid: "This file can't be brought in",
};

/** Bring progress from another device: read the file, ask for its password if it has one, show what it holds, then bring it in. */
export function ImportDialog({ file, onClose, onChooseAnother, onImported, startAt = "/home" }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "reading" });
  const [password, setPassword] = useState("");

  async function read(chosen: File, pass: string) {
    const result = await previewFile(chosen, pass);
    if (result.ok) return setState({ kind: "preview", preview: result.preview, error: null });
    if (result.problem === "password-needed") return setState({ kind: "password", error: pass ? result.message : null });
    if (result.problem === "wrong-password") return setState({ kind: "password", error: result.message });
    setState({ kind: "problem", problem: result.problem, message: result.message });
  }

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (file && !dialog.open) dialog.showModal();
    if (!file && dialog.open) dialog.close();
    if (!file) return;
    setPassword("");
    setState({ kind: "reading" });
    void read(file, "");
  }, [file]);

  async function bringIn(preview: PreviewView) {
    if (!file) return;
    setState({ kind: "bringing", preview });
    const result = await confirmFile(file, password);
    if (result.ok) {
      setState({ kind: "done", answers: result.answers });
      onImported?.();
      if (!onImported) router.refresh();
    } else {
      setState({ kind: "preview", preview, error: result.message });
    }
  }

  return (
    <dialog ref={ref} className="data-dialog data-dialog--wide" aria-labelledby="import-title" aria-busy={state.kind === "reading" || state.kind === "bringing"} onClose={onClose}>
      <div className="data-dialog__body">
        {state.kind === "reading" && (
          <>
            <span className="data-dialog__icon data-dialog__icon--pulse" aria-hidden>
              <UploadSimple size={28} weight="duotone" />
            </span>
            <h2 id="import-title" className="heading-3">
              Reading your file…
            </h2>
            <p className="text-secondary" role="status">
              Checking that {file?.name ?? "it"} is whole and really from Mindspark.
            </p>
          </>
        )}

        {state.kind === "password" && (
          <form
            className="data-dialog__form"
            onSubmit={(event) => {
              event.preventDefault();
              if (!file || !password) return;
              setState({ kind: "reading" });
              void read(file, password);
            }}
          >
            <span className="data-dialog__icon" aria-hidden>
              <LockKey size={28} weight="duotone" />
            </span>
            <h2 id="import-title" className="heading-3">
              This file is locked
            </h2>
            <p className="text-secondary">Type the password you chose when you downloaded it.</p>
            <div className="field">
              <label className="field__label" htmlFor="import-password">
                Password for {file?.name}
              </label>
              <input
                id="import-password"
                className={`input${state.error ? " is-error" : ""}`}
                type="password"
                autoComplete="off"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(state.error)}
                aria-describedby={state.error ? "import-password-error" : undefined}
              />
              {state.error && (
                <p id="import-password-error" className="field__error" role="alert">
                  <WarningCircle size={16} aria-hidden /> {state.error}
                </p>
              )}
            </div>
            <div className="data-dialog__actions">
              <button type="submit" className="btn btn--primary" disabled={!password}>
                Open the file
              </button>
              <button type="button" className="btn btn--secondary" onClick={onClose}>
                Cancel
              </button>
            </div>
          </form>
        )}

        {(state.kind === "preview" || state.kind === "bringing") && (
          <>
            <h2 id="import-title" className="heading-3">
              {state.kind === "preview" && state.preview.blocked ? "This account already has progress" : "Is this your progress?"}
            </h2>
            <ImportPreview preview={state.preview} />
            {state.kind === "preview" && state.preview.blocked ? (
              <p className="banner banner--warning">
                <WarningCircle size={18} aria-hidden /> A file can only come into an account that hasn&apos;t been used yet, so two records are never mixed. Create a
                new account for it, or ask your teacher for help.
              </p>
            ) : (
              <p className="text-sm text-secondary">
                Bringing it in also takes the name, class, subjects and reading settings from the file. Your progress will show that it came from another device.
              </p>
            )}
            {state.kind === "preview" && state.error && (
              <p role="alert" className="banner banner--error">
                <WarningCircle size={18} aria-hidden /> {state.error}
              </p>
            )}
            <div className="data-dialog__actions">
              {!(state.kind === "preview" && state.preview.blocked) && (
                <button type="button" className="btn btn--primary" disabled={state.kind === "bringing"} onClick={() => void bringIn(state.preview)} autoFocus>
                  {state.kind === "bringing" ? "Bringing it in…" : "Bring it in"}
                </button>
              )}
              <button type="button" className="btn btn--secondary" disabled={state.kind === "bringing"} onClick={onClose}>
                {state.kind === "preview" && state.preview.blocked ? "Close" : "Cancel"}
              </button>
            </div>
          </>
        )}

        {state.kind === "done" && (
          <>
            <span className="data-dialog__icon data-dialog__icon--success" aria-hidden>
              <CheckCircle size={28} weight="duotone" />
            </span>
            <h2 id="import-title" className="heading-3">
              Your progress is here
            </h2>
            <p className="text-secondary" role="status">
              {state.answers > 0 ? `${state.answers.toLocaleString("en-GB")} answers and everything with them` : "Everything in the file"} came in. Carry on where you
              stopped.
            </p>
            <div className="data-dialog__actions">
              {startAt === "/home" ? (
                <Link href="/home" className="btn btn--primary" autoFocus={Boolean(onImported)}>
                  Go to Home
                </Link>
              ) : (
                <a href={startAt} className="btn btn--primary" autoFocus>
                  Carry on to your invitation
                </a>
              )}
              {!onImported && (
                <button type="button" className="btn btn--secondary" onClick={onClose}>
                  Stay on Profile
                </button>
              )}
            </div>
          </>
        )}

        {state.kind === "problem" && (
          <>
            <span className={`data-dialog__icon${state.problem === "newer" ? "" : " data-dialog__icon--error"}`} aria-hidden>
              {state.problem === "newer" ? <ArrowsClockwise size={28} weight="duotone" /> : <FileX size={28} weight="duotone" />}
            </span>
            <h2 id="import-title" className="heading-3">
              {TITLES[state.problem] ?? "That didn't work"}
            </h2>
            <p className="text-secondary" role="alert">
              {state.message}
            </p>
            <div className="data-dialog__actions">
              <button type="button" className="btn btn--primary" onClick={onChooseAnother}>
                Choose another file
              </button>
              <button type="button" className="btn btn--secondary" onClick={onClose}>
                Close
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
