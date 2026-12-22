"use client";

import { useId, useState } from "react";
import { ArrowRight, FileArrowUp } from "@phosphor-icons/react";
import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_BYTES } from "@/lib/domain/materials/sections";
import { useStartHomework } from "./homework-composer";
import { StartError } from "./start-error";

/** An assignment as a PDF or Word file, read with the Study Lab's extraction. */
export function UploadForm() {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [local, setLocal] = useState<string | null>(null);
  const { start, busy, error } = useStartHomework();

  function choose(next: File | null) {
    setLocal(null);
    if (next && next.size > MAX_UPLOAD_BYTES) {
      setLocal(`That file is too big. The limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
      setFile(null);
      return;
    }
    setFile(next);
  }

  return (
    <form
      className="hw-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!file) return;
        const body = new FormData();
        body.set("kind", "file");
        body.set("file", file);
        void start(body);
      }}
    >
      <label className={`hw-drop${file ? " has-file" : ""}`} htmlFor={id}>
        <FileArrowUp size={30} weight="duotone" aria-hidden />
        <strong>{file ? file.name : "Choose your assignment"}</strong>
        <small>{file ? `${Math.max(1, Math.round(file.size / 1024))} KB` : "PDF, Word (.docx), .txt or .md, up to 5 MB"}</small>
        <input id={id} type="file" className="hw-drop__input" accept={ACCEPTED_EXTENSIONS.join(",")} onChange={(e) => choose(e.target.files?.[0] ?? null)} />
      </label>
      <div className="hw-form__bar">
        <span className="hw-form__hint">A scanned PDF has no text to read: take a photo of the page instead.</span>
        <button type="submit" className="btn btn--primary" disabled={busy || !file}>
          {busy ? "Reading the file…" : "Read my questions"}
          {!busy && <ArrowRight size={18} aria-hidden />}
        </button>
      </div>
      {local && (
        <p className="banner banner--error hw-form__error" role="alert">
          {local}
        </p>
      )}
      <StartError error={error} />
    </form>
  );
}
