"use client";

import { Printer } from "@phosphor-icons/react";

/** Opens the browser's print dialog; the sheet's print stylesheet does the rest. */
export function PrintButton({ label = "Print" }: { label?: string }) {
  return (
    <button type="button" className="btn btn--secondary" onClick={() => window.print()}>
      <Printer size={18} aria-hidden /> {label}
    </button>
  );
}
