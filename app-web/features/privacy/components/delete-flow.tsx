"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight, DownloadSimple, Trash, WarningCircle } from "@phosphor-icons/react";
import { aboutToDelete } from "@/features/offline/device/forget";
import { ExportDialog } from "@/features/profile/components/export-dialog";
import { deleteMyAccount, type DeleteState } from "@/features/privacy/server/actions";
import { DeleteConfirm } from "./delete-confirm";

export interface DeleteHoldings {
  answers: number;
  lessons: number;
  materials: number;
  sessions: number;
}

interface Props {
  /** Null for a guest. */
  account: { signInName: string } | null;
  holdings: DeleteHoldings;
}

const INITIAL: DeleteState = {};

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

function whatGoes({ answers, lessons, materials, sessions }: DeleteHoldings, signedIn: boolean): string[] {
  const lines = [
    answers > 0 ? `${plural(answers, "question", "questions")} answered, with your mastery and XP` : "Your mastery, XP and streak",
    lessons > 0 ? `${plural(lessons, "lesson", "lessons")} opened, and your learning history` : "Your learning history",
    sessions > 0 ? `${plural(sessions, "exam paper or Teach Me Back answer", "exam papers and Teach Me Back answers")}` : "Exam practice and Teach Me Back answers",
    materials > 0 ? `${plural(materials, "study lab material", "study lab materials")} and their questions` : "Anything you added to the study lab",
    "Your settings, school name and logo, and your tutor key",
  ];
  if (signedIn) lines.push("Your account: name, sign-in name and password");
  return lines;
}

/** Two clear steps, so it can't happen by accident: the download first, then the password and one tick. */
export function DeleteFlow({ account, holdings }: Props) {
  const [step, setStep] = useState<"offer" | "confirm">("offer");
  const [exporting, setExporting] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [state, action, pending] = useActionState(deleteMyAccount, INITIAL);
  const noun = account ? "account" : "progress";

  return (
    <div className="pv-delete">
      <header className="pv-delete__head">
        <span className="eyebrow">Your data</span>
        <h1>{account ? "Delete my account" : "Delete my progress"}</h1>
        <p>
          {account
            ? `Your account ${account.signInName} and everything in it will be deleted from Mindspark. This can't be undone.`
            : "Everything Mindspark keeps for this device will be deleted. This can't be undone."}
        </p>
        <ol className="pv-steps" aria-label="Steps">
          <li className={step === "offer" ? "is-current" : "is-done"} aria-current={step === "offer" ? "step" : undefined}>
            <span aria-hidden>1</span> Keep a copy
          </li>
          <li className={step === "confirm" ? "is-current" : ""} aria-current={step === "confirm" ? "step" : undefined}>
            <span aria-hidden>2</span> Confirm
          </li>
        </ol>
      </header>

      <div className="pv-delete__grid">
        <div className="pv-card pv-delete__main">
          {step === "offer" ? (
            <>
              <span className="pv-card__icon" aria-hidden>
                <DownloadSimple size={28} weight="duotone" />
              </span>
              <h2 className="heading-3">First, keep a copy of your progress</h2>
              <p className="text-secondary">
                Download it in one file. If you ever come back, on this device or another, you can bring it into a new account and carry on where you stopped.
              </p>
              {downloaded && (
                <p className="banner banner--success" role="status">
                  Your progress file is in your Downloads.
                </p>
              )}
              <div className="pv-actions">
                <button type="button" className="btn btn--primary" onClick={() => setExporting(true)}>
                  <DownloadSimple size={18} aria-hidden /> Download my progress
                </button>
                <button type="button" className="btn btn--secondary" onClick={() => setStep("confirm")}>
                  {downloaded ? "Next" : "Skip, I don't need it"} <ArrowRight size={16} aria-hidden />
                </button>
              </div>
              <Link href="/profile#your-data" className="pv-keep">
                Keep my {noun}
              </Link>
            </>
          ) : (
            <form action={action} onSubmit={() => void aboutToDelete()} className="pv-confirm" noValidate>
              <span className="pv-card__icon pv-card__icon--danger" aria-hidden>
                <Trash size={28} weight="duotone" />
              </span>
              <h2 className="heading-3">{account ? "Confirm it's you" : "Are you sure?"}</h2>
              <DeleteConfirm signedIn={Boolean(account)} state={state} />
              {state.error && !state.field && (
                <p className="banner banner--error" role="alert">
                  <WarningCircle size={18} aria-hidden /> {state.error}
                </p>
              )}
              <div className="pv-actions">
                <button type="submit" className="btn btn--danger" disabled={pending}>
                  <Trash size={18} aria-hidden /> {pending ? "Deleting…" : account ? "Delete my account" : "Delete my progress"}
                </button>
                <button type="button" className="btn btn--secondary" onClick={() => setStep("offer")} disabled={pending}>
                  Back
                </button>
              </div>
              <Link href="/profile#your-data" className="pv-keep">
                Keep my {noun}
              </Link>
            </form>
          )}
        </div>

        <aside className="pv-card pv-delete__list" aria-labelledby="pv-goes-title">
          <h2 id="pv-goes-title" className="heading-4">
            What will be deleted
          </h2>
          <ul>
            {whatGoes(holdings, Boolean(account)).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <p className="text-xs text-muted">
            A file you downloaded stays yours. Read more in the <Link href="/privacy#how-long">privacy notice</Link>.
          </p>
        </aside>
      </div>

      <ExportDialog
        open={exporting}
        onClose={() => {
          setExporting(false);
        }}
        onDone={() => setDownloaded(true)}
      />
    </div>
  );
}
