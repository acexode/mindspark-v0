"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { X } from "@phosphor-icons/react";
import { QrCode } from "@/components/ui/qr-code";
import { memberCount } from "@/features/classes/server/teacher-actions";
import { showClassCode } from "@/lib/domain/classes/code";

interface Props {
  classId: string;
  className: string;
  teacher: string;
  code: string;
  joining: boolean;
  initialCount: number;
  /** Where the QR code leads; none when no phone could reach this computer. */
  link?: string;
}

const POLL_MS = 5000;

/** The code, filling a projector: big enough for the back row, with a count that climbs as students join. No names. */
export function CodeScreen({ classId, className, teacher, code, joining, initialCount, link }: Props) {
  const [count, setCount] = useState(initialCount);
  useEffect(() => {
    if (!joining) return;
    let busy = false;
    const timer = window.setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      const n = await memberCount(classId).catch(() => null);
      busy = false;
      if (n !== null) setCount(n);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [classId, joining]);

  return (
    <main className="tch-screen">
      <Link href={`/teach/classes/${classId}`} className="tch-screen__close" aria-label="Back to the class">
        <X size={26} weight="bold" aria-hidden />
      </Link>
      <header>
        <h1>{className}</h1>
        <p>{teacher}</p>
      </header>
      {joining ? (
        <>
          <div className="tch-screen__join" data-alone={!link || undefined}>
            {link && <QrCode text={link} label={`QR code to join ${className}`} />}
            <p className="tch-screen__code" aria-label={`Class code ${code.split("").join(" ")}`}>
              {showClassCode(code)
                .split(" ")
                .map((part, i) => (
                  <span key={i} aria-hidden="true">
                    {part}
                  </span>
                ))}
            </p>
          </div>
          {link ? (
            <ol className="tch-screen__steps">
              <li>Scan this with a phone, or open Mindspark</li>
              <li>Choose Classes and type the code</li>
              <li>Read what your teacher sees, then join</li>
            </ol>
          ) : (
            <ol className="tch-screen__steps">
              <li>Open Mindspark and log in</li>
              <li>Choose Classes in the menu</li>
              <li>Type this code</li>
            </ol>
          )}
          <p className="tch-screen__count" aria-live="polite">
            <b className="num">{count}</b> {count === 1 ? "student is" : "students are"} in
          </p>
        </>
      ) : (
        <div className="tch-screen__shut">
          <p>Joining is closed.</p>
          <Link className="btn btn--lg tch-chalk-btn" href={`/teach/classes/${classId}?tab=settings`}>
            Open it in Settings
          </Link>
        </div>
      )}
    </main>
  );
}
