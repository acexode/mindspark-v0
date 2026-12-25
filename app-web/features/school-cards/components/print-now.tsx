"use client";

import { Printer } from "@phosphor-icons/react";

export function PrintNow({ children }: { children: React.ReactNode }) {
  return (
    <button type="button" className="btn btn--primary" onClick={() => window.print()}>
      <Printer size={18} aria-hidden /> {children}
    </button>
  );
}
