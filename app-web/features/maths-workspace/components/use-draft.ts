"use client";

import { useEffect, useRef } from "react";
import { saveWorkspaceDraft } from "../server/actions";

const SAVE_AFTER_MS = 800;

/**
 * Saves the working lines a moment after they change, so a reload or a lost connection picks up where the student
 * was. Saving stops once the answer is submitted (the server clears the draft then). A failed save is ignored: the
 * lines are still on screen, and the next change tries again.
 */
export function useDraftSaving(ref: string, lines: string[], stopped: boolean): void {
  const first = useRef(true);
  useEffect(() => {
    // The lines the page opened with are already saved.
    if (first.current) {
      first.current = false;
      return;
    }
    if (stopped) return;
    const timer = window.setTimeout(() => {
      void saveWorkspaceDraft(ref, lines).catch(() => undefined);
    }, SAVE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [ref, lines, stopped]);
}
