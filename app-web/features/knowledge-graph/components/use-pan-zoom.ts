"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";

export interface View {
  x: number;
  y: number;
  k: number;
}

const MIN_K = 0.4;
const MAX_K = 1.6;
const PAN_STEP = 48;
/** Margin kept round a node brought into view. */
const REVEAL_MARGIN = 24;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Pan by dragging (one finger or the mouse), zoom with two fingers, ctrl + wheel (a trackpad pinch) or the
 * buttons, and the keyboard: arrows pan, + and − zoom, 0 fits. Plain wheel scrolling is left to the page.
 */
export interface FocusBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Margin kept round the focused lane when the map opens. */
const FIT_MARGIN = 16;
/**
 * The smallest scale the map opens at. Below this the node names are too small to read on a laptop, so a lane
 * wider than the stage opens from its left edge and is panned instead (plan §12, round 8).
 */
export const MIN_FIT_K = 0.85;

export function usePanZoom(
  stageRef: RefObject<HTMLDivElement | null>,
  width: number,
  height: number,
  setStageHeight: (h: number) => void,
  /** The part that must be fully in view on load (the focused topic's lane); the whole drawing when absent. */
  focus?: FocusBox,
) {
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; k: number } | null>(null);
  const fx = focus?.x ?? 0;
  const fy = focus?.y ?? 0;
  const fw = focus?.w ?? width;
  const fh = focus?.h ?? height;

  const fit = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const w = el.clientWidth;
    // A whole small subject keeps readable text and is panned; a focused lane is shrunk to fit if it must.
    const k = clamp((w - FIT_MARGIN * 2) / fw, MIN_FIT_K, 1);
    const h = Math.min(Math.max(height * k, 280), 600);
    setStageHeight(h);
    // Horizontally: the focused part centred (or from its left edge when wider than the stage).
    const x = width * k <= w ? (w - width * k) / 2 : w >= fw * k ? (w - fw * k) / 2 - fx * k : FIT_MARGIN - fx * k;
    // Vertically: the whole drawing when it fits; otherwise as much above the focused part as still keeps it in view.
    let y = (h - height * k) / 2;
    if (height * k > h) {
      const highest = FIT_MARGIN - fy * k; // focused part's top at the stage top
      const lowest = h - FIT_MARGIN - (fy + fh) * k; // focused part's bottom at the stage bottom
      y = lowest > highest ? highest : Math.max(lowest, Math.min(0, highest));
    }
    setView({ k, x, y });
  }, [stageRef, width, height, setStageHeight, fx, fy, fw, fh]);

  useEffect(() => {
    fit();
  }, [fit]);

  const zoomAt = useCallback((factor: number, cx: number, cy: number) => {
    setView((v) => {
      const k = clamp(v.k * factor, MIN_K, MAX_K);
      const ratio = k / v.k;
      return { k, x: cx - (cx - v.x) * ratio, y: cy - (cy - v.y) * ratio };
    });
  }, []);

  // React's wheel listener is passive, so a trackpad pinch (ctrl + wheel) would zoom the page too.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [stageRef, zoomAt]);

  const zoomBy = useCallback(
    (factor: number) => {
      const el = stageRef.current;
      zoomAt(factor, (el?.clientWidth ?? 0) / 2, (el?.clientHeight ?? 0) / 2);
    },
    [stageRef, zoomAt],
  );

  /**
   * Pans just enough to bring a box (map coordinates) into view. `coveredRight` is how much of the stage's right
   * side something lies over (the details panel on a wide screen), so the box lands to the left of it.
   */
  const reveal = useCallback(
    (nx: number, ny: number, nw: number, nh: number, coveredRight = 0) => {
      const el = stageRef.current;
      if (!el) return;
      setView((v) => {
        const left = v.x + nx * v.k;
        const top = v.y + ny * v.k;
        const right = left + nw * v.k;
        const bottom = top + nh * v.k;
        let { x, y } = v;
        if (left < REVEAL_MARGIN) x += REVEAL_MARGIN - left;
        else if (right > el.clientWidth - coveredRight - REVEAL_MARGIN) x -= right - (el.clientWidth - coveredRight - REVEAL_MARGIN);
        if (top < REVEAL_MARGIN) y += REVEAL_MARGIN - top;
        else if (bottom > el.clientHeight - REVEAL_MARGIN) y -= bottom - (el.clientHeight - REVEAL_MARGIN);
        return x === v.x && y === v.y ? v : { ...v, x, y };
      });
    },
    [stageRef],
  );

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    const moves: Record<string, [number, number]> = { ArrowLeft: [PAN_STEP, 0], ArrowRight: [-PAN_STEP, 0], ArrowUp: [0, PAN_STEP], ArrowDown: [0, -PAN_STEP] };
    if (moves[e.key]) {
      const [dx, dy] = moves[e.key];
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    } else if (e.key === "+" || e.key === "=") zoomBy(1.2);
    else if (e.key === "-" || e.key === "_") zoomBy(1 / 1.2);
    else if (e.key === "0") fit();
    else return;
    e.preventDefault();
  };

  const local = (e: { clientX: number; clientY: number }) => {
    const rect = stageRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const pointerHandlers = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if ((e.target as Element).closest("button, a")) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pointers.current.set(e.pointerId, local(e));
      if (pointers.current.size === 2) {
        const [a, b] = [...pointers.current.values()];
        pinch.current = { distance: Math.hypot(a.x - b.x, a.y - b.y), k: view.k };
      }
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      const previous = pointers.current.get(e.pointerId);
      if (!previous) return;
      const point = local(e);
      pointers.current.set(e.pointerId, point);
      if (pointers.current.size === 2 && pinch.current) {
        const [a, b] = [...pointers.current.values()];
        const distance = Math.hypot(a.x - b.x, a.y - b.y);
        const target = clamp((pinch.current.k * distance) / pinch.current.distance, MIN_K, MAX_K);
        zoomAt(target / view.k, (a.x + b.x) / 2, (a.y + b.y) / 2);
        return;
      }
      setView((v) => ({ ...v, x: v.x + point.x - previous.x, y: v.y + point.y - previous.y }));
    },
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      pointers.current.delete(e.pointerId);
      if (pointers.current.size < 2) pinch.current = null;
    },
    onPointerCancel: (e: PointerEvent<HTMLDivElement>) => {
      pointers.current.delete(e.pointerId);
      pinch.current = null;
    },
  };

  return { view, fit, zoomBy, reveal, onKeyDown, pointerHandlers };
}
