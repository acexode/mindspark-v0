"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "@/features/classes/server/teacher-actions";

/** Runs a server action from a button: whether it is busy, and in words what went wrong. */
export function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<ActionResult | void>, after?: () => void) =>
    start(async () => {
      setError(null);
      try {
        const result = await action();
        if (result && !result.ok) setError(result.message);
        else after?.();
      } catch (e) {
        // A redirect travels as an error and has to go on its way.
        if (e && typeof e === "object" && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e;
        setError("That didn't reach us. Check your connection and try again.");
      }
    });
  return { pending, error, run };
}
