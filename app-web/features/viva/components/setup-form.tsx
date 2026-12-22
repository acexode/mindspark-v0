"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { ShieldCheck } from "@phosphor-icons/react";
import { MAX_UPLOAD_BYTES } from "@/lib/domain/materials/sections";
import { TIMER_CHOICES } from "@/lib/domain/viva/kinds";
import type { SessionLength, VivaEngine, VivaKind } from "@/lib/domain/viva/types";
import type { CourseOption } from "@/lib/server/viva/source";
import { SourceFields, type SourceState } from "./source-fields";
import { VivaModelDialog } from "./viva-model-dialog";

interface Props {
  kind: Pick<VivaKind, "id" | "source" | "sourceLabel" | "level" | "questions">;
  engine: VivaEngine | null;
  sendsOnline: boolean;
  courses: CourseOption[];
}

const timerLabel = (s: number | null) => (s ? `${s / 60} min` : "Off");

/** What the student brings and how the session should run; then they meet the panel. */
export function SetupForm({ kind, engine, sendsOnline, courses }: Props) {
  const router = useRouter();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<SourceState>({ mode: "upload", title: "", text: "", brief: "", topic: "", courseId: courses[0]?.courseId ?? "", topicId: courses[0]?.modules[0]?.id ?? "" });
  const [length, setLength] = useState<SessionLength>("standard");
  const [timer, setTimer] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  function check(): string | null {
    const file = fileRef.current?.files?.[0];
    if (kind.source === "document" && source.mode === "upload" && !file) return "Choose your file first, or paste the text instead.";
    if (kind.source === "document" && source.mode === "upload" && file && file.size > MAX_UPLOAD_BYTES) return `That file is too big. The limit is ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`;
    if (kind.source === "document" && source.mode === "paste" && source.text.trim().length < 240) return "Paste more of your document: the panel needs at least a few paragraphs.";
    if (kind.source === "brief" && source.brief.trim().length < 80) return "Write a few more lines about yourself, so the panel has something to ask about.";
    if (kind.source === "topic" && source.topic.trim().length < 8) return "Type the topic you will speak on.";
    if (kind.source === "course" && !source.topicId) return "Choose a course and a module.";
    return null;
  }

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const fields: Record<string, string> = { kind: kind.id, length, timer: String(timer ?? 0) };
      if (kind.source === "brief") fields.brief = source.brief;
      if (kind.source === "topic") fields.topic = source.topic;
      if (kind.source === "course") Object.assign(fields, { courseId: source.courseId, topicId: source.topicId });
      if (kind.source === "document") Object.assign(fields, { title: source.title, ...(source.mode === "paste" ? { text: source.text } : {}) });
      const file = kind.source === "document" && source.mode === "upload" ? fileRef.current?.files?.[0] : undefined;
      let response: Response;
      if (file) {
        const body = new FormData();
        for (const [key, value] of Object.entries(fields)) body.set(key, value);
        body.set("file", file);
        response = await fetch("/api/v1/viva", { method: "POST", body });
      } else {
        response = await fetch("/api/v1/viva", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(fields) });
      }
      const data = (await response.json().catch(() => null)) as { id?: string; error?: string } | null;
      if (!response.ok || !data?.id) throw new Error(data?.error ?? "That did not work. Try again.");
      router.push(engine ? `/viva/${data.id}` : `/viva/${data.id}/questions`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That did not work. Try again.");
      setBusy(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const problem = check();
    if (problem) return setError(problem);
    if (engine === "local") return setAsking(true);
    void create();
  }

  const counts = kind.source === "topic" ? null : kind.questions;
  return (
    <form className="viva-form card" onSubmit={submit} noValidate aria-describedby={error ? `${id}-error` : undefined}>
      <fieldset className="viva-form__group">
        <legend className="viva-form__legend">
          <span className="viva-step">1</span> {kind.sourceLabel}
        </legend>
        <SourceFields kind={kind} state={source} onChange={setSource} fileRef={fileRef} courses={courses} />
      </fieldset>

      <fieldset className="viva-form__group">
        <legend className="viva-form__legend">
          <span className="viva-step">2</span> How it runs
        </legend>
        <div className="viva-form__options">
          {counts && (
            <div className="field">
              <span className="field__label" id={`${id}-length`}>
                Length
              </span>
              <div className="segmented" role="radiogroup" aria-labelledby={`${id}-length`}>
                {(["short", "standard"] as const).map((value) => (
                  <button key={value} type="button" role="radio" aria-checked={length === value} className="segmented__btn" onClick={() => setLength(value)}>
                    {value === "short" ? "Short" : "Standard"} <span className="text-muted">· {counts[value]} questions</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="field">
            <span className="field__label" id={`${id}-timer`}>
              Timer per answer
            </span>
            <div className="segmented" role="radiogroup" aria-labelledby={`${id}-timer`}>
              {TIMER_CHOICES.map((value) => (
                <button key={value ?? 0} type="button" role="radio" aria-checked={timer === value} className="segmented__btn" onClick={() => setTimer(value)}>
                  {timerLabel(value)}
                </button>
              ))}
            </div>
            <span className="field__hint">{timer ? "A clock runs while you answer. Going over is noted in your feedback, never cut off." : "No clock. Take the time you need."}</span>
          </div>
        </div>
      </fieldset>

      <p className="viva-form__privacy text-sm text-muted">
        <ShieldCheck size={16} aria-hidden />
        {sendsOnline
          ? "An online model is set up, so your text is sent to that provider to run the panel. It is kept here until you delete the session."
          : "Your text stays on this laptop. Only the model running here reads it."}
      </p>

      {error && (
        <p id={`${id}-error`} className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      <div className="viva-form__actions">
        <button type="submit" className="btn btn--primary btn--lg" disabled={busy}>
          {busy ? (kind.source === "document" ? "Reading your document…" : "Getting the panel ready…") : engine ? "Meet the panel" : "Make my list of likely questions"}
        </button>
        {!engine && <span className="text-sm text-muted">No model is available just now, so the live panel is off.</span>}
      </div>
      <VivaModelDialog
        open={asking}
        onClose={() => setAsking(false)}
        onContinue={() => {
          setAsking(false);
          void create();
        }}
      />
    </form>
  );
}
