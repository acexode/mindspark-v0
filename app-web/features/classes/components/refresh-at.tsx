"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const LONGEST = 6 * 60 * 60_000;

/** Draws the page again when a test opens or its results are due, so nobody has to press reload. */
export function RefreshAt({ at, now }: { at: number; now: number }) {
  const router = useRouter();
  useEffect(() => {
    // Measured from the server's clock; a second late rather than a moment early.
    const wait = at - now + 1000;
    if (wait <= 0 || wait > LONGEST) return;
    const timer = window.setTimeout(() => router.refresh(), wait);
    return () => window.clearTimeout(timer);
  }, [at, now, router]);
  return null;
}
