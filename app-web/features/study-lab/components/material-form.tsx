"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ChatsCircle, FileArrowUp, ListChecks, ShieldCheck, Sparkle } from "@phosphor-icons/react";
import { ACCEPTED_EXTENSIONS, MAX_PASTED_CHARS, MAX_UPLOAD_BYTES } from "@/lib/domain/materials/sections";
import type { MaterialTask } from "@/lib/server/ai/materials";

const TASKS: { value: MaterialTask; title: string; hint: string; Icon: typeof Sparkle }[] = [
  { value: "explain", title: "Explain it", hint: "A summary, the key ideas and a clear explanation", Icon: ChatsCircle },
  { value: "questions", title: "Write questions", hint: "Multiple choice questions to practise on", Icon: ListChecks },
  { value: "both", title: "Both", hint: "Explanation first, then questions", Icon: Sparkle },
];

/** Paste text or upload a file, choose what to do with it, and go to the material with that task already running. */
export function MaterialForm({ sendsOnline }: { sendsOnline: boolean }) {
  const router = useRouter();
  const textId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"paste" | "upload">("paste");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [task, setTask] = useState<MaterialTask>("both");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const file = fileRef.current?.files?.[0];
    if (mode === "paste" && text.trim().length === 0) return setError("Paste some text first.");
    if (mode === "upload" && !file) return setError("Choose a file to upload.");
    if (mode === "upload" && file && file.size > MAX_UPLOAD_BYTES) return setError(`That file is too big. The limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);

    setBusy(true);
    try {
      let response: Response;
      if (mode === "upload" && file) {
        const body = new FormData();
        body.set("file", file);
        body.set("title", title);
        response = await fetch("/api/v1/materials", { method: "POST", body });
      } else {
        response = await fetch("/api/v1/materials", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, title }) });
      }
      const data = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!response.ok || !data?.id) throw new Error(data?.error ?? "That did not work. Try again.");
      router.push(`/study-lab/${data.id}?run=${task}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
      setBusy(false);
    }
  }

  return (
    <form className="card card--padded material-form" onSubmit={submit} noValidate>
      <div className="material-form__head">
        <h2 className="heading-3">Add study material</h2>
        <div className="segmented" role="group" aria-label="How to add it">
          <button type="button" className="segmented__btn" aria-pressed={mode === "paste"} onClick={() => setMode("paste")}>
            Paste text
          </button>
          <button type="button" className="segmented__btn" aria-pressed={mode === "upload"} onClick={() => setMode("upload")}>
            <FileArrowUp size={16} aria-hidden /> Upload a file
          </button>
        </div>
      </div>

      <div className="field">
        <label className="field__label" htmlFor={`${textId}-title`}>
          Title (optional)
        </label>
        <input id={`${textId}-title`} className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Lecture 4: Cell membranes" />
      </div>

      {mode === "paste" ? (
        <div className="field">
          <label className="field__label" htmlFor={textId}>
            Your notes or text
          </label>
          <textarea id={textId} className="input material-form__text" rows={9} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste lecture notes, a textbook passage, an article…" />
          <span className="field__hint text-num">
            {text.length.toLocaleString("en")} / {MAX_PASTED_CHARS.toLocaleString("en")} characters
          </span>
        </div>
      ) : (
        <div className="field">
          <label className="field__label" htmlFor={`${textId}-file`}>
            File
          </label>
          <input
            id={`${textId}-file`}
            ref={fileRef}
            className="input material-form__file"
            type="file"
            accept={ACCEPTED_EXTENSIONS.join(",")}
            onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")}
          />
          <span className="field__hint">
            {fileName || "PDF, Word (.docx), .txt or .md, up to 5 MB. Scanned pages and images cannot be read yet."}
          </span>
        </div>
      )}

      <fieldset className="wizard-fieldset">
        <legend className="field__label">What should Mindspark do?</legend>
        <div className="material-form__tasks" role="radiogroup" aria-label="Task">
          {TASKS.map(({ value, title: label, hint, Icon }) => (
            <button key={value} type="button" role="radio" aria-checked={task === value} className={task === value ? "option-card is-on" : "option-card"} onClick={() => setTask(value)}>
              <Icon size={22} aria-hidden />
              <span>
                <strong>{label}</strong>
                <small>{hint}</small>
              </span>
            </button>
          ))}
        </div>
      </fieldset>

      <p className="material-form__privacy text-sm text-muted">
        <ShieldCheck size={16} aria-hidden />
        {sendsOnline
          ? "An online model is set up, so your text may be sent to that provider to write the answer. With no internet, it is handled on this laptop instead."
          : "Your text stays on this laptop. It is only read by the model running here."}
      </p>

      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn--primary btn--lg" disabled={busy}>
        {busy ? "Adding…" : "Add and start"}
      </button>
    </form>
  );
}
