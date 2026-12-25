"use client";

import { useState, useTransition } from "react";
import type { Said } from "@/features/school-server/server/actions";

/** Does one thing on the server and keeps what it said about it. */
export function useSaid() {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<Said | null>(null);
  const run = (action: () => Promise<Said>, then?: () => void) =>
    start(async () => {
      setSaid(null);
      try {
        const result = await action();
        setSaid(result);
        if (result.ok) then?.();
      } catch {
        setSaid({ ok: false, message: "The server didn't answer. Check that it is on, then try again." });
      }
    });
  return { pending, said, run };
}
