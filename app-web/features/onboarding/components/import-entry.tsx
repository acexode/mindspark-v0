"use client";

import { useRef, useState } from "react";
import { ArrowSquareIn } from "@phosphor-icons/react";
import { FILE_EXTENSION } from "@/lib/domain/portable/format";
import { ImportDialog } from "@/features/profile/components/import-dialog";

/**
 * "I have a progress file from another device", on the first onboarding step for a signed-in student. It opens the
 * same import dialog as Profile → Your data; once the file is in, the profile it brings is already set up, so the
 * wizard is skipped (`onImported`).
 */
export function ImportEntry({ onImported, startAt }: { onImported: () => void; startAt: string }) {
  const [file, setFile] = useState<File | null>(null);
  const picker = useRef<HTMLInputElement>(null);

  function choose() {
    if (!picker.current) return;
    picker.current.value = "";
    picker.current.click();
  }

  return (
    <div className="wizard-import">
      <span className="wizard-import__icon" aria-hidden>
        <ArrowSquareIn size={22} weight="duotone" />
      </span>
      <p className="wizard-import__text">
        <strong>Studied on Mindspark before?</strong>
        <span>If you have a progress file from another device, bring it in and skip these questions.</span>
      </p>
      <button type="button" className="btn btn--secondary btn--sm" onClick={choose}>
        I have a progress file
      </button>
      <input
        ref={picker}
        type="file"
        accept={`${FILE_EXTENSION},application/gzip,application/octet-stream`}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
      />
      <ImportDialog file={file} onClose={() => setFile(null)} onChooseAnother={choose} onImported={onImported} startAt={startAt} />
    </div>
  );
}
