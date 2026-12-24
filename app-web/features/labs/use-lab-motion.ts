"use client";

import { useEffect, useRef, useState } from "react";

/** True when the student's setting or the device asks for reduced motion: engines then change state instantly. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(document.documentElement.dataset.motion === "reduce" || media.matches);
    read();
    media.addEventListener("change", read);
    return () => media.removeEventListener("change", read);
  }, []);
  return reduced;
}

/**
 * Calls `tick` every animation frame with the seconds since the last one while `running`. The callback may change
 * between renders; the loop always calls the latest.
 */
export function useFrameLoop(running: boolean, tick: (dt: number) => void): void {
  const latest = useRef(tick);
  latest.current = tick;
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      // The first frame can carry a time from just before the loop began, so never less than nothing.
      const dt = Math.max(0, Math.min(0.1, (now - last) / 1000));
      last = now;
      latest.current(dt);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running]);
}

/** A number typed by a student: "0,45" and " 0.45 " both read as 0.45; anything else is null. */
export function parseCell(text: string): number | null {
  const t = text.trim().replace(",", ".").replace(/^−/, "-");
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function formatValue(value: number, decimals: number): string {
  return value.toFixed(decimals).replace("-", "−");
}
