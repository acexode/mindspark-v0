"use client";

import { useCallback, useEffect, useState, type PointerEvent, type RefObject } from "react";

const EDGE = 8;

/** Lets the student move the calculator by its top bar when it covers something. Null until it has been moved. */
export function useDrag(panel: RefObject<HTMLElement | null>) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);

  const keepIn = useCallback(
    (x: number, y: number) => {
      const box = panel.current?.getBoundingClientRect();
      if (!box) return { x, y };
      return { x: Math.min(Math.max(x, EDGE), window.innerWidth - box.width - EDGE), y: Math.min(Math.max(y, EDGE), Math.max(window.innerHeight - box.height - EDGE, EDGE)) };
    },
    [panel],
  );

  useEffect(() => {
    if (!at) return;
    const onResize = () => setAt((now) => now && keepIn(now.x, now.y));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [at, keepIn]);

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || window.innerWidth < 760 || (e.target instanceof Element && e.target.closest("button"))) return;
    const box = panel.current?.getBoundingClientRect();
    if (!box) return;
    const bar = e.currentTarget;
    const from = { x: e.clientX - box.left, y: e.clientY - box.top };
    bar.setPointerCapture(e.pointerId);
    const move = (m: globalThis.PointerEvent) => setAt(keepIn(m.clientX - from.x, m.clientY - from.y));
    const end = () => {
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", end);
      bar.removeEventListener("pointercancel", end);
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  };
  return { at, onPointerDown };
}
