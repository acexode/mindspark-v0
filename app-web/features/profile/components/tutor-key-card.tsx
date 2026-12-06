"use client";

import { useActionState, useState, useTransition } from "react";
import { CheckCircle, Key, ShieldCheck, Trash } from "@phosphor-icons/react";
import { removeTutorKey, saveTutorKey, type TutorKeyResult } from "@/features/profile/server/tutor-key-actions";

/** Lets a student add their own online-model key. The saved key is never sent back here, only its last 4 characters. */
export function TutorKeyCard({ maskedKey }: { maskedKey: string | null }) {
  const [result, save, saving] = useActionState<TutorKeyResult | null, FormData>(saveTutorKey, null);
  const [removing, startRemove] = useTransition();
  const [removedMessage, setRemovedMessage] = useState<string | null>(null);

  return (
    <article id="tutor-key" className="card card--padded tutor-key-card">
      <div className="tutor-key-card__head">
        <Key size={20} aria-hidden />
        <h2 className="heading-4">Online tutor key</h2>
        {maskedKey ? (
          <span className="badge badge--success">
            <CheckCircle size={14} weight="fill" aria-hidden /> Connected
          </span>
        ) : (
          <span className="badge">Not set</span>
        )}
      </div>
      <p className="text-sm text-secondary">
        Lets the tutor use a free online model (for example from Groq) when you are online. Offline, it falls back to lesson
        guidance on its own. Your questions and the lesson text you are reading go to that provider under your own account, so
        read its privacy terms first.
      </p>
      {maskedKey && (
        <p role="status" className="text-sm">
          Saved key: <code className="text-mono">{maskedKey}</code>
        </p>
      )}
      <form
        action={(formData) => {
          setRemovedMessage(null);
          save(formData);
        }}
        className="tutor-key-form"
      >
        <div className="field">
          <label className="field__label" htmlFor="profile-api-key">
            {maskedKey ? "Replace key" : "API key"}
          </label>
          <input id="profile-api-key" className="input text-mono" name="apiKey" type="password" autoComplete="off" spellCheck={false} placeholder="Paste your key" />
        </div>
        <div className="tutor-key-actions">
          <button type="submit" className="btn btn--primary btn--sm" disabled={saving}>
            {saving ? "Checking…" : maskedKey ? "Replace key" : "Save key"}
          </button>
          {maskedKey && (
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              disabled={removing}
              onClick={() => startRemove(async () => setRemovedMessage((await removeTutorKey()).message))}
            >
              <Trash size={16} aria-hidden /> Remove
            </button>
          )}
        </div>
      </form>
      {(removedMessage || result) && (
        <p role="status" className={!removedMessage && result && !result.ok ? "banner banner--error" : "banner banner--info"}>
          {removedMessage ?? result?.message}
        </p>
      )}
      <p className="text-xs text-muted tutor-key-card__note">
        <ShieldCheck size={14} aria-hidden /> Stored only on this laptop. Sent only to your provider, never to Mindspark.
      </p>
    </article>
  );
}
