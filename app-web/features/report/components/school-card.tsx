"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Buildings, Trash, UploadSimple } from "@phosphor-icons/react";
import { saveSchool } from "@/features/report/server/school-actions";
import type { SchoolBranding } from "@/lib/domain/report/types";
import { shrinkLogo } from "@/lib/utils/shrink-logo";

export function SchoolCard({ school }: { school: SchoolBranding | null }) {
  const router = useRouter();
  const [name, setName] = useState(school?.name ?? "");
  const [logo, setLogo] = useState<string | undefined>(school?.logo);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    try {
      setLogo(await shrinkLogo(file));
      setMessage(null);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read that image.");
    }
  }

  function save(next: { name: string; logo?: string }) {
    start(async () => {
      const result = await saveSchool(next);
      setMessage(result.ok ? (next.name ? "Saved. It now appears on the report." : "Removed.") : "Could not save. Set up your profile first.");
      router.refresh();
    });
  }

  return (
    <details className="rpt-school no-print" open={!school}>
      <summary>
        <Buildings size={18} aria-hidden /> {school ? "School name and logo" : "Add your school's name and logo"}
      </summary>
      <form
        className="rpt-school__form"
        onSubmit={(event) => {
          event.preventDefault();
          save({ name, logo });
        }}
      >
        <div className="field">
          <label className="field__label" htmlFor="school-name">School name</label>
          <input id="school-name" className="input" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="For example, Unity College" />
        </div>
        <div className="rpt-school__logo">
          {/* eslint-disable-next-line @next/next/no-img-element -- a small data URL, nothing to optimise */}
          {logo ? <img src={logo} alt="Your school's logo" /> : <span aria-hidden>No logo</span>}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
          <button type="button" className="btn btn--secondary btn--sm" onClick={() => fileRef.current?.click()}>
            <UploadSimple size={16} aria-hidden /> {logo ? "Change logo" : "Choose logo"}
          </button>
          {logo && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setLogo(undefined)}>
              <Trash size={16} aria-hidden /> Remove logo
            </button>
          )}
        </div>
        <div className="rpt-school__actions">
          <button type="submit" className="btn btn--primary btn--sm" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
          {school && (
            <button type="button" className="btn btn--ghost btn--sm" disabled={pending} onClick={() => { setName(""); setLogo(undefined); save({ name: "" }); }}>
              Clear school
            </button>
          )}
          {message && <span role="status" className="text-sm text-muted">{message}</span>}
        </div>
      </form>
    </details>
  );
}
