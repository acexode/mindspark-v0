"use client";

import { useEffect, useRef } from "react";
import { WhatsappLogo } from "@phosphor-icons/react";
import { QrCode } from "@/components/ui/qr-code";
import { CopyButton } from "@/features/classes/components/teacher/copy-button";
import type { MadeInvite } from "@/features/schools/server/staff-actions";
import { showInviteCode } from "@/lib/domain/schools/codes";

/** An invitation, the one time it can be seen. */
export function InviteCard({ invite, school, children }: { invite: MadeInvite; school: string; children: React.ReactNode }) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), [invite.code]);
  const message = `Hello ${invite.name}. ${school} is using Mindspark, and this is your invitation to join its staff: ${invite.link ?? `open Mindspark, choose "Type a code" and use ${showInviteCode(invite.code)}`}\nIt works once, until ${invite.until}.`;
  return (
    <section className="sch-invite" aria-labelledby="invite-title">
      <div className="sch-invite__main">
        <h2 id="invite-title" ref={title} tabIndex={-1}>
          {invite.name}&apos;s invitation is ready
        </h2>
        <p>Send it to them yourself. Mindspark doesn&apos;t send messages.</p>
        <dl>
          {invite.link && (
            <div>
              <dt>Link</dt>
              <dd className="sch-invite__link">{invite.link}</dd>
            </div>
          )}
          <div>
            <dt>Code</dt>
            <dd className="tch-code-inline">{showInviteCode(invite.code)}</dd>
          </div>
          <div>
            <dt>Works until</dt>
            <dd>{invite.until}</dd>
          </div>
        </dl>
        <div className="tch-form__actions">
          <a className="btn btn--primary" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
            <WhatsappLogo size={18} aria-hidden /> Send on WhatsApp
          </a>
          <CopyButton text={invite.link ?? message} label={invite.link ? "Copy the link" : "Copy the message"} className="btn btn--secondary" />
        </div>
        <p className="sch-invite__once">This is the only time you can see it. Anyone who opens it first can join as {invite.name}, so send it to nobody else. If it goes astray, cancel it on the staff page.</p>
        <div className="tch-form__actions">{children}</div>
      </div>
      {invite.link && (
        <figure>
          <QrCode text={invite.link} label={`QR code of ${invite.name}'s invitation`} />
          <figcaption>If they&apos;re with you, they can scan this.</figcaption>
        </figure>
      )}
    </section>
  );
}
