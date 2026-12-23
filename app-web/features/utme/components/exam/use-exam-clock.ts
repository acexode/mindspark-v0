"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Seconds left, from the server's deadline. The offset between the server's clock and this laptop's is
 * measured once at load, so a wrong laptop clock cannot add or remove time.
 */
export function useExamClock(deadline: string, serverNow: string, onExpire: () => void): number {
  const offset = useRef(Date.parse(serverNow) - Date.now());
  const end = Date.parse(deadline);
  const left = () => Math.max(0, Math.round((end - (Date.now() + offset.current)) / 1000));
  const [seconds, setSeconds] = useState(left);
  // Which deadline has been dealt with: one that is moved later can run out again.
  const expired = useRef<number | null>(null);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    const tick = () => {
      const s = left();
      setSeconds(s);
      if (s === 0 && expired.current !== end) {
        expired.current = end;
        expire.current();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end]);

  return seconds;
}

export function formatClock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
