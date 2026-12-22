"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Camera, FileArrowUp, Keyboard, ShieldCheck } from "@phosphor-icons/react";
import type { LimitKind } from "@/lib/domain/ai-usage/limits";
import { PhotoForm } from "./photo-form";
import { TypedForm } from "./typed-form";
import { UploadForm } from "./upload-form";

type Mode = "type" | "upload" | "photo";
export type PhotoState = { ready: true } | { ready: false; reason: "offline" } | { ready: false; reason: "limited"; kind: LimitKind };

const MODES: Array<{ value: Mode; title: string; hint: string; Icon: typeof Keyboard }> = [
  { value: "type", title: "Type it", hint: "Always works, even offline", Icon: Keyboard },
  { value: "upload", title: "Upload the sheet", hint: "PDF or Word", Icon: FileArrowUp },
  { value: "photo", title: "Take a photo", hint: "Of a printed or neat sheet", Icon: Camera },
];

/** Sends what the student brought to be read, then opens the session to confirm the questions. */
export function useStartHomework() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; limited?: LimitKind } | null>(null);

  async function start(body: FormData | { text: string }) {
    setBusy(true);
    setError(null);
    try {
      const response =
        body instanceof FormData
          ? await fetch("/api/v1/homework", { method: "POST", body })
          : await fetch("/api/v1/homework", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await response.json().catch(() => null)) as { id?: string; error?: string; limited?: LimitKind | null } | null;
      if (!response.ok || !data?.id) {
        setError({ message: data?.error ?? "That didn't work. Try again.", limited: data?.limited ?? undefined });
        setBusy(false);
        return;
      }
      router.push(`/homework/${data.id}`);
    } catch {
      setError({ message: "Mindspark couldn't be reached. Check your connection and try again." });
      setBusy(false);
    }
  }

  return { start, busy, error };
}

export function HomeworkComposer({ photo, online }: { photo: PhotoState; online: boolean }) {
  const [mode, setMode] = useState<Mode>("type");
  return (
    <section className="hw-composer" aria-label="Bring your homework">
      <div className="hw-composer__tabs" role="tablist" aria-label="How do you want to bring it?">
        {MODES.map(({ value, title, hint, Icon }) => (
          <button
            key={value}
            type="button"
            role="tab"
            id={`hw-tab-${value}`}
            aria-selected={mode === value}
            aria-controls="hw-panel"
            className="hw-composer__tab"
            onClick={() => setMode(value)}
          >
            <Icon size={22} weight={mode === value ? "fill" : "regular"} aria-hidden />
            <span>
              <strong>{title}</strong>
              <small>{hint}</small>
            </span>
          </button>
        ))}
      </div>
      <div id="hw-panel" role="tabpanel" aria-labelledby={`hw-tab-${mode}`} className="hw-composer__panel">
        {mode === "type" && <TypedForm />}
        {mode === "upload" && <UploadForm />}
        {mode === "photo" && <PhotoForm photo={photo} onType={() => setMode("type")} />}
      </div>
      <p className="hw-composer__privacy">
        <ShieldCheck size={16} aria-hidden />
        {online
          ? "Your questions may be sent to the online model that helps you. Photos are read once and never kept."
          : "Your questions stay on this laptop, read only by the model running here."}
      </p>
    </section>
  );
}
