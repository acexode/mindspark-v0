"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";

/** Copies the code for a class group chat. Hidden where the browser gives no clipboard (plain http on a school hub). */
export function CopyButton({ text, label, className = "tch-board__tool" }: { text: string; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      window.setTimeout(() => setDone(false), 2500);
    } catch {
      // The code is on the screen to copy by hand.
    }
  };
  return (
    <button type="button" className={className} onClick={() => void copy()}>
      {done ? <Check size={18} weight="bold" aria-hidden /> : <Copy size={18} aria-hidden />}
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}
