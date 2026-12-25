"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";

export function CopyLink({ link }: { link: string }) {
  const [said, setSaid] = useState("Copy the link");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setSaid("Copied");
    } catch {
      // Plain http on a school's own network has no clipboard.
      setSaid("Can't copy here: use the QR code");
    }
  };
  return (
    <button type="button" className="btn btn--secondary btn--sm" onClick={() => void copy()}>
      {said === "Copied" ? <Check size={16} weight="bold" aria-hidden /> : <Copy size={16} aria-hidden />} <span aria-live="polite">{said}</span>
    </button>
  );
}
