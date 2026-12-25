"use client";

import { useEffect } from "react";
import type { Outbox } from "./outbox";

/** The moments that matter to unsent work: the connection comes back, the page is hidden, or somebody tries to close it. */
export function useLeaving<V>(outbox: Outbox<V> | null, unsaved: boolean): void {
  useEffect(() => {
    if (!outbox) return;
    const hide = () => {
      if (document.visibilityState === "hidden") void outbox.flush();
    };
    window.addEventListener("online", outbox.retry);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("online", outbox.retry);
      document.removeEventListener("visibilitychange", hide);
      void outbox.flush(); // going to another page of the app
    };
  }, [outbox]);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);
}
