"use client";

import { useEffect, useId, useState } from "react";
import { ArrowRight, Camera, CloudSlash, Keyboard } from "@phosphor-icons/react";
import { LimitNotice } from "@/components/ui/limit-notice";
import type { PhotoState } from "./homework-composer";
import { useStartHomework } from "./homework-composer";
import { StartError } from "./start-error";

/** Photos are shrunk in the browser before they are sent: smaller to upload, cheaper to read, and just as legible. */
const LONG_SIDE = 1600;

async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("shrink"))), "image/jpeg", 0.85));
}

/**
 * A photo of the sheet, read by the online vision model only: a small local model cannot read handwriting or
 * printed maths reliably. When none is available the form says why and offers typing instead.
 */
export function PhotoForm({ photo, onType }: { photo: PhotoState; onType(): void }) {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const { start, busy, error } = useStartHomework();

  useEffect(() => {
    if (!file) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (!photo.ready) {
    return (
      <div className="hw-photo-off">
        {photo.reason === "limited" ? (
          <LimitNotice kind={photo.kind} surface="homework" />
        ) : (
          <div className="hw-photo-off__note">
            <CloudSlash size={26} weight="duotone" aria-hidden />
            <div>
              <p className="hw-photo-off__title">Photos need the online model</p>
              <p>
                Reading handwriting and printed maths from a picture takes the online model, and it isn&apos;t available on this laptop right now. Type the question
                instead: the help, the step checker and practice all work just the same.
              </p>
            </div>
          </div>
        )}
        <button type="button" className="btn btn--primary" onClick={onType}>
          <Keyboard size={18} aria-hidden /> Type it instead
        </button>
      </div>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!file) return;
    const body = new FormData();
    body.set("kind", "photo");
    let blob: Blob = file;
    try {
      blob = await shrink(file);
    } catch {
      // The original goes as it is; the server checks its size and type.
    }
    body.set("file", blob, "homework.jpg");
    await start(body);
  }

  return (
    <form className="hw-form" onSubmit={(e) => void submit(e)}>
      <label className={`hw-drop hw-drop--photo${file ? " has-file" : ""}`} htmlFor={id}>
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local object URL, never sent anywhere
          <img src={preview} alt="The photo you chose" className="hw-drop__preview" />
        ) : (
          <Camera size={30} weight="duotone" aria-hidden />
        )}
        <strong>{file ? "Use a different photo" : "Take or choose a photo"}</strong>
        <small>Flat, in good light, one page at a time. Neat handwriting works; printed is best.</small>
        <input id={id} type="file" className="hw-drop__input" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </label>
      <div className="hw-form__bar">
        <span className="hw-form__hint">The photo is read once to copy out the questions, then thrown away.</span>
        <button type="submit" className="btn btn--primary" disabled={busy || !file}>
          {busy ? "Reading the photo…" : "Read my questions"}
          {!busy && <ArrowRight size={18} aria-hidden />}
        </button>
      </div>
      <StartError error={error} />
    </form>
  );
}
