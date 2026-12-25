"use client";

import { useEffect, useState } from "react";
import { CheckCircle, X } from "@phosphor-icons/react";
import { sentLine } from "@/lib/domain/offline/wording";
import { dismissSent, useOffline } from "../device";

/** Long enough to read twice. */
const STAYS_MS = 9000;

/** What came of the work done without a connection: one line that leaves by itself, or waits while it is being read. */
export function SentLine({ xp }: { xp: boolean }) {
  const { lastSent } = useOffline();
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!lastSent || held) return;
    const timer = window.setTimeout(dismissSent, STAYS_MS);
    return () => window.clearTimeout(timer);
  }, [lastSent, held]);

  return (
    <div className="ofl-sent-place" role="status">
      {lastSent && (
        <div className="ofl-sent" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
          <CheckCircle size={20} weight="fill" className="ofl-ok" aria-hidden />
          <p>{sentLine(lastSent, { xp })}</p>
          <button type="button" className="btn btn--ghost btn--icon btn--sm" onClick={dismissSent} aria-label="Dismiss">
            <X size={16} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
