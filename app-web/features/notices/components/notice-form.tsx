"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MAX_BODY, MAX_TITLE, type NoticeErrors } from "@/lib/domain/notices/words";
import type { Checked, NoticeDraft } from "@/lib/server/notices/send";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { previewNotice, sendTheNotice } from "../server/notice-actions";
import { AudiencePicker, type ClassPick } from "./audience-picker";
import { NoticePreview } from "./notice-preview";

const EMPTY: NoticeDraft = { title: "", body: "", who: "students-and-parents", whole: true, classIds: [] };

/** Write it, choose who, look at it as they will, then send. Nothing goes until the last button. */
export function NoticeForm({ schoolId, school, by, classes }: { schoolId: string; school: string; by: string; classes: ClassPick[] }) {
  const router = useRouter();
  const [draft, setDraft] = useState(EMPTY);
  const [errors, setErrors] = useState<NoticeErrors>({});
  const [ready, setReady] = useState<Extract<Checked, { ok: true }> | null>(null);
  const [sent, setSent] = useState(false);
  const { pending, error, run } = useAction();
  const written = Boolean(draft.title.trim() || draft.body.trim());

  useEffect(() => {
    if (!written || sent) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [written, sent]);

  const change = (patch: Partial<NoticeDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setErrors({});
  };
  const look = () =>
    run(async () => {
      const checked = await previewNotice(schoolId, draft);
      if (checked.ok) {
        setReady(checked);
        window.scrollTo({ top: 0 });
        return;
      }
      if ("message" in checked) return checked;
      setErrors(checked.errors);
      const first = checked.errors.title ? "ntc-title" : checked.errors.body ? "ntc-body" : null;
      if (first) document.getElementById(first)?.focus();
    });
  const send = () =>
    run(
      () => sendTheNotice(schoolId, draft),
      () => {
        setSent(true);
        router.push(`/school/${schoolId}/notices?sent=1`);
      },
    );

  if (ready) return <NoticePreview ready={ready} school={school} by={by} pending={pending || sent} error={error} onBack={() => setReady(null)} onSend={send} />;
  const left = MAX_BODY - draft.body.length;
  return (
    <form
      className="tch-form ntc-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        look();
      }}
    >
      <div className="field">
        <label className="field__label" htmlFor="ntc-title">
          Title
        </label>
        <input id="ntc-title" className="input" value={draft.title} maxLength={MAX_TITLE} autoComplete="off" placeholder="Mid-term break" aria-invalid={errors.title ? true : undefined} aria-describedby={errors.title ? "ntc-title-error" : undefined} onChange={(e) => change({ title: e.target.value })} />
        {errors.title && (
          <p className="field__error" id="ntc-title-error" role="alert">
            {errors.title}
          </p>
        )}
      </div>
      <div className="field">
        <label className="field__label" htmlFor="ntc-body">
          Message
        </label>
        <textarea id="ntc-body" className="input ntc-text" rows={8} value={draft.body} aria-invalid={errors.body ? true : undefined} aria-describedby={errors.body ? "ntc-body-error ntc-left" : "ntc-left"} onChange={(e) => change({ body: e.target.value })} />
        <p className="field__hint" id="ntc-left" data-over={left < 0 || undefined}>
          {left < 0 ? `${-left} too many characters` : left < 200 ? `${left} characters left` : "Plain words only. Nobody can reply, so say who to phone or see if they have a question."}
        </p>
        {errors.body && (
          <p className="field__error" id="ntc-body-error" role="alert">
            {errors.body}
          </p>
        )}
      </div>
      <AudiencePicker draft={draft} classes={classes} error={errors.classes} onChange={change} />
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      <div className="tch-form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? "One moment…" : "See it as they will"}
        </button>
        <span className="field__hint">Nothing is sent yet.</span>
      </div>
    </form>
  );
}
