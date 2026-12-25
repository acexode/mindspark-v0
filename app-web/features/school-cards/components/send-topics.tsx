"use client";

import { useState } from "react";
import { PaperPlaneTilt } from "@phosphor-icons/react";
import { copyText } from "@/lib/utils/copy-text";

/** Hands the lesson names and links to whatever the parent writes to their child with. Mindspark sends nothing itself. */
export function SendTopics({ name, message }: { name: string; message: string }) {
  const [state, setState] = useState<"idle" | "copied" | "by-hand">("idle");
  const send = async () => {
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text: message });
        return;
      }
      setState((await copyText(message)) ? "copied" : "by-hand");
    } catch (error) {
      // They closed the phone's share sheet: nothing to say. Otherwise they copy it by hand.
      if (!(error instanceof DOMException && error.name === "AbortError")) setState("by-hand");
    }
  };
  return (
    <div className="rc-send">
      <button type="button" className="btn btn--secondary" onClick={() => void send()}>
        <PaperPlaneTilt size={18} aria-hidden /> Send these to {name}
      </button>
      <p role="status">{state === "copied" && `Copied. Paste it in a message to ${name}.`}</p>
      {state === "by-hand" && (
        <label>
          Copy this into a message to {name}
          <textarea className="input" readOnly rows={6} value={message} onFocus={(e) => e.currentTarget.select()} />
        </label>
      )}
    </div>
  );
}
