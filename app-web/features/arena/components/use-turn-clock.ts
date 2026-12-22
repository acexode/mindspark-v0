"use client";

import { useEffect, useRef, useState } from "react";

export interface ClockInput {
  /** Changes for every new question, so the clock restarts. */
  key: string;
  graceMs: number;
  limitMs: number;
  /** Time already gone on the server's clock (a reload resumes rather than restarts). */
  elapsedMs: number;
}

export interface ClockState {
  phase: "reading" | "answering" | "over";
  /** Milliseconds since the question was first shown. */
  t: number;
  graceLeftMs: number;
  answerLeftMs: number;
}

const TICK_MS = 100;

/**
 * Draws the server's clock for one question. The browser only displays time; the server judges it. `running` stops
 * the clock once an answer is in. `onExpire` is called once, when the answer time runs out.
 */
export function useTurnClock(input: ClockInput | null, running: boolean, onExpire: () => void): ClockState {
  const origin = useRef(0);
  const expired = useRef(false);
  const expire = useRef(onExpire);
  expire.current = onExpire;
  const [t, setT] = useState(0);

  useEffect(() => {
    if (!input) return;
    origin.current = performance.now() - input.elapsedMs;
    expired.current = false;
    setT(input.elapsedMs);
  }, [input?.key]); // eslint-disable-line react-hooks/exhaustive-deps -- restart only for a new question

  useEffect(() => {
    if (!input || !running) return;
    const id = window.setInterval(() => {
      const now = performance.now() - origin.current;
      setT(now);
      if (!expired.current && now >= input.graceMs + input.limitMs) {
        expired.current = true;
        expire.current();
      }
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [input, running]);

  if (!input) return { phase: "reading", t: 0, graceLeftMs: 0, answerLeftMs: 0 };
  const graceLeftMs = Math.max(0, input.graceMs - t);
  const answerLeftMs = Math.max(0, Math.min(input.limitMs, input.graceMs + input.limitMs - t));
  return { phase: graceLeftMs > 0 ? "reading" : answerLeftMs > 0 ? "answering" : "over", t, graceLeftMs, answerLeftMs };
}
