"use client";

import { Printer } from "@phosphor-icons/react";

export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button type="button" className="btn btn--primary" onClick={() => window.print()}>
      <Printer size={18} aria-hidden /> {label}
    </button>
  );
}
