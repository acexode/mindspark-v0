"use client";

import { useState } from "react";
import { QrCode } from "@/components/ui/qr-code";
import { useAction } from "@/features/classes/components/teacher/use-action";
import { cancelParentCode, makeParentCode, type MadeCode } from "@/features/family/server/student-actions";
import { CopyLink } from "./copy-link";

const until = (at: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(at));

/** A one-use code to hand to a parent. On screen once: after a reload it can only be replaced or cancelled. */
export function ParentCode({ waiting }: { waiting: string[] }) {
  const [made, setMade] = useState<Extract<MadeCode, { ok: true }> | null>(null);
  const { pending, error, run } = useAction();
  const make = () =>
    run(async () => {
      const result = await makeParentCode();
      if (result.ok) setMade(result);
      return result;
    });
  const cancel = () => run(cancelParentCode, () => setMade(null));
  const isOut = made !== null || waiting.length > 0;

  return (
    <div className="fam-give">
      {made ? (
        <div className="fam-give__code" role="status">
          {made.link && <QrCode text={made.link} label="QR code that opens the link for a parent" />}
          <div>
            <b>{made.shown}</b>
            <p>
              They scan this, or open the link on their phone. It works once, until <span suppressHydrationWarning>{until(made.expiresAt)}</span>. Give it only to your own parent or guardian: we won&apos;t show it again.
            </p>
            {made.link && <CopyLink link={made.link} />}
          </div>
        </div>
      ) : waiting[0] ? (
        <p>
          You made a code that works until <span suppressHydrationWarning>{until(waiting[0])}</span>. We can&apos;t show it again. If you&apos;ve lost it, make a new one and the old one stops working.
        </p>
      ) : (
        <p>Make a code and give it to them. It works once, for 48 hours, and you&apos;ll see here when they&apos;re linked.</p>
      )}
      {error && (
        <p className="field__error" role="alert">
          {error}
        </p>
      )}
      <div className="fam-give__do">
        <button type="button" className={isOut ? "btn btn--secondary" : "btn btn--primary"} onClick={make} disabled={pending}>
          {isOut ? "Make a new code" : "Make a code"}
        </button>
        {isOut && (
          <button type="button" className="btn btn--ghost" onClick={cancel} disabled={pending}>
            Cancel the code
          </button>
        )}
      </div>
    </div>
  );
}
