"use client";

import { useEffect } from "react";
import { rememberLook } from "../look";

/** Keeps the student's reading settings on the device for the offline page, as they are now and whenever they change. */
export function RememberLook({ level, asks }: { level: string; asks: boolean }) {
  useEffect(() => {
    const keep = () => rememberLook(level, asks);
    keep();
    const watcher = new MutationObserver(keep);
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["data-dyslexia", "data-contrast", "data-motion", "data-read-aloud", "style"] });
    return () => watcher.disconnect();
  }, [level, asks]);
  return null;
}
