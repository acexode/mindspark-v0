"use client";

import { useEffect, useRef, useState } from "react";
import type { SaveResult } from "@/features/academics/server/actions";

export type SaveStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: string } | { kind: "error"; message: string };

/**
 * Keeps a piece of state saved: after each change it waits a moment (so typing a score is one save, not three),
 * then sends the whole value. Only the latest value is ever sent; a save that comes back late is ignored.
 */
export function useAutosave<T>(value: T, save: (value: T) => Promise<SaveResult>, delayMs = 700): SaveStatus {
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const first = useRef(true);
  const version = useRef(0);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const mine = ++version.current;
    const timer = setTimeout(() => {
      setStatus({ kind: "saving" });
      save(value)
        .then((result) => {
          if (mine !== version.current) return;
          setStatus(result.ok ? { kind: "saved", at: result.savedAt } : { kind: "error", message: result.message });
        })
        .catch(() => {
          if (mine === version.current) setStatus({ kind: "error", message: "Couldn't save just now. Check your connection; your changes are still here." });
        });
    }, delayMs);
    return () => clearTimeout(timer);
  }, [value, save, delayMs]);

  return status;
}

export function SaveIndicator({ status }: { status: SaveStatus }) {
  const text =
    status.kind === "saving" ? "Saving…" : status.kind === "saved" ? "Saved" : status.kind === "error" ? status.message : "Changes save as you go";
  return (
    <p className="acad-save" data-state={status.kind} role="status" aria-live="polite">
      <span className="acad-save__dot" aria-hidden />
      {text}
    </p>
  );
}

/** A short id for a new row: lower-case letters and digits, as the server expects. */
export function newId(): string {
  return Math.random().toString(36).slice(2, 10) || "x";
}
