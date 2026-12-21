"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowSquareIn, ClockCounterClockwise, DownloadSimple, ShieldCheck, Trash } from "@phosphor-icons/react";
import type { ImportRecord } from "@/lib/domain/student/types";
import { FILE_EXTENSION } from "@/lib/domain/portable/format";
import { ExportDialog } from "./export-dialog";
import { ImportDialog } from "./import-dialog";
import { formatDay } from "./import-preview";

interface Props {
  signedIn: boolean;
  /** False for a browser that has never saved anything: there is nothing to download yet. */
  hasProfile: boolean;
  imports: ImportRecord[];
}

/**
 * Your data: download everything Mindspark keeps about you, or bring it from another device. Downloading works for
 * guests too (it is their data); bringing progress in needs an account, so it is kept under a name.
 */
export function YourDataCard({ signedIn, hasProfile, imports }: Props) {
  const [exporting, setExporting] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  function choose() {
    if (!picker.current) return;
    picker.current.value = "";
    picker.current.click();
  }

  return (
    <section id="your-data" className="card card--padded your-data" aria-labelledby="your-data-title">
      <div className="your-data__head">
        <h2 id="your-data-title" className="heading-4">
          Your data
        </h2>
        <p className="text-sm text-muted">Everything Mindspark keeps about you, in one file that belongs to you.</p>
      </div>

      {imports.map((record) => (
        <p key={record.at} className="your-data__provenance text-sm">
          <ClockCounterClockwise size={16} aria-hidden /> Brought from another device on {formatDay(record.at)}
          {record.answers > 0 ? `, with ${record.answers.toLocaleString("en-GB")} answers` : ""}.
        </p>
      ))}

      <div className="your-data__rows">
        <div className="your-data__row">
          <span className="your-data__icon" aria-hidden>
            <DownloadSimple size={22} weight="duotone" />
          </span>
          <div className="your-data__text">
            <h3>Download my progress</h3>
            <p className="text-sm text-secondary">
              Your answers, lessons, exam practice and study lab notes in a {FILE_EXTENSION} file. Keep it as a backup, or use it to move to another device.
            </p>
          </div>
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => setExporting(true)} disabled={!hasProfile} aria-describedby={hasProfile ? undefined : "your-data-empty"}>
            Download
          </button>
        </div>
        {!hasProfile && (
          <p id="your-data-empty" className="text-xs text-muted your-data__aside">
            Nothing to download yet. Open a lesson or answer a question first.
          </p>
        )}

        <div className="your-data__row">
          <span className="your-data__icon" aria-hidden>
            <ArrowSquareIn size={22} weight="duotone" />
          </span>
          <div className="your-data__text">
            <h3>Bring progress from another device</h3>
            <p className="text-sm text-secondary">
              {signedIn
                ? "Studied on a laptop before? Choose the file you downloaded there. You'll see what's in it before anything changes."
                : "Log in or create an account first, so the progress you bring is kept safe under your name."}
            </p>
          </div>
          {signedIn ? (
            <button type="button" className="btn btn--secondary btn--sm" onClick={choose}>
              Choose file
            </button>
          ) : (
            <Link href="/signup" className="btn btn--secondary btn--sm">
              Create an account
            </Link>
          )}
        </div>
      </div>

      <div className="your-data__rows your-data__rows--danger">
        <div className="your-data__row">
          <span className="your-data__icon your-data__icon--danger" aria-hidden>
            <Trash size={22} weight="duotone" />
          </span>
          <div className="your-data__text">
            <h3>{signedIn ? "Delete my account" : "Delete my progress"}</h3>
            <p className="text-sm text-secondary">
              {signedIn
                ? "Removes your account and everything in it from Mindspark. You'll be offered a download first."
                : "Removes everything Mindspark keeps for this device. You'll be offered a download first."}
            </p>
          </div>
          <Link href="/profile/delete" className="btn btn--secondary btn--sm your-data__delete">
            Delete…
          </Link>
        </div>
      </div>

      <p className="text-xs text-muted your-data__note">
        <ShieldCheck size={14} aria-hidden /> Never in the file: your password or your tutor key. <Link href="/privacy">How we look after your data</Link>
      </p>

      <input
        ref={picker}
        type="file"
        accept={`${FILE_EXTENSION},application/gzip,application/octet-stream`}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
      />
      <ExportDialog open={exporting} onClose={() => setExporting(false)} />
      <ImportDialog file={file} onClose={() => setFile(null)} onChooseAnother={choose} />
    </section>
  );
}
