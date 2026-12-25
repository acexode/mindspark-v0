"use client";

import { useState } from "react";
import { problemLine, waitingLine } from "@/lib/domain/offline/wording";
import { sendNow, useOffline } from "../device";
import { useDeviceWord } from "../use-device-word";

/** Work not sent yet: how much, that it is safe, and what would send it. Nothing when there is none. */
export function WaitingNote() {
  const { waiting, online, problem } = useOffline();
  const device = useDeviceWord();
  const [sending, setSending] = useState(false);
  if (waiting === 0) return null;
  const signedOut = problem === "signed-out";

  return (
    <div className="ofl-waiting">
      <p>
        <strong>{waitingLine(waiting, device)}</strong>
        <span>{signedOut ? problemLine("signed-out", device) : online ? "They go by themselves. You can also send them now." : "They go by themselves when you are back online."}</span>
      </p>
      {signedOut && online ? (
        // A whole new page on purpose: the offline app has no router to ask.
        <a className="btn btn--secondary btn--sm" href="/login">
          Log in
        </a>
      ) : (
        online && (
          <button
            type="button"
            className="btn btn--secondary btn--sm"
            disabled={sending}
            onClick={() => {
              setSending(true);
              void sendNow().finally(() => setSending(false));
            }}
          >
            {sending ? "Sending\u2026" : "Send now"}
          </button>
        )
      )}
    </div>
  );
}
