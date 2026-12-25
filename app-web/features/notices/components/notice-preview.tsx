"use client";

import { plural } from "@/lib/domain/classes/labels";
import type { Reach } from "@/lib/server/notices/reach";
import type { Checked } from "@/lib/server/notices/send";
import { listWords } from "@/lib/domain/schools/staff-rules";
import { NoticeBody } from "./notice-board";

interface Props {
  ready: Extract<Checked, { ok: true }>;
  school: string;
  by: string;
  pending: boolean;
  error: string | null;
  onBack: () => void;
  onSend: () => void;
}

/** The notice exactly as it will look, who can open it, and who has to be told another way. */
export function NoticePreview({ ready: { title, body, to, reach }, school, by, pending, error, onBack, onSend }: Props) {
  return (
    <div className="ntc-preview">
      <section className="ntc" aria-label="As they will see it">
        <ul className="ntc-list">
          <li>
            <div className="ntc-open">
              <h2 className="ntc-title">{title}</h2>
              <span className="ntc-new">New</span>
              <span className="ntc-when">Now</span>
            </div>
            <NoticeBody body={body} by={by} school={school} />
          </li>
        </ul>
      </section>
      <section className="ntc-reach" aria-label="Who it goes to">
        <h2>{to}</h2>
        <p>{canOpenWords(reach)}</p>
        {missed(reach).map((line) => (
          <p key={line} className="ntc-missed">
            {line}
          </p>
        ))}
      </section>
      {error && (
        <p className="banner banner--error" role="alert">
          {error}
        </p>
      )}
      <div className="tch-form__actions">
        <button type="button" className="btn btn--primary" disabled={pending} onClick={onSend}>
          {pending ? "Sending…" : "Send it now"}
        </button>
        <button type="button" className="btn btn--secondary" disabled={pending} onClick={onBack}>
          Go back and change it
        </button>
      </div>
    </div>
  );
}

function canOpenWords({ students, parents, staff, canOpen }: Reach): string {
  if (canOpen === 0) return "Nobody it is for has a Mindspark account yet, so nobody will see it.";
  const parts = [students > 0 ? plural(students, "student") : "", parents > 0 ? plural(parents, "parent") : "", staff > 0 ? `${staff} of your staff` : ""].filter(Boolean);
  return `${listWords(parts)} can open it in Mindspark. No text message or email is sent.`;
}

function missed({ withoutLogIn, withoutParent }: Reach): string[] {
  return [
    withoutLogIn > 0 ? `${plural(withoutLogIn, "student")} can't log in yet and won't see it.` : "",
    withoutParent > 0 ? `${plural(withoutParent, "student")} ${withoutParent === 1 ? "has" : "have"} no parent linked. Tell those families another way.` : "",
  ].filter(Boolean);
}
