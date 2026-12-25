"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { copyText } from "@/lib/utils/copy-text";

/** Copies the code for a class group chat. */
export function CopyButton({ text, label, className = "tch-board__tool" }: { text: string; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    // If it can't be copied, the code is on the screen to copy by hand.
    if (!(await copyText(text))) return;
    setDone(true);
    window.setTimeout(() => setDone(false), 2500);
  };
  return (
    <button type="button" className={className} onClick={() => void copy()}>
      {done ? <Check size={18} weight="bold" aria-hidden /> : <Copy size={18} aria-hidden />}
      <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}
