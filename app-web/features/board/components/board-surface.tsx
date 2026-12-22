"use client";

import { useEffect, useRef, useState } from "react";
import type { Box } from "@/lib/domain/board/view";
import type { BoardStore } from "../engine/board";
import { featureFinder } from "../engine/features";
import { makeScene } from "../engine/make-scene";
import { paintScene } from "../engine/paint";
import { readPalette, watchPalette } from "../engine/palette";
import { Pointers } from "../engine/pointers";
import { LabelLayer } from "./label-layer";

interface Props {
  board: BoardStore;
  /** What to show when the board opens. */
  home: Box | null;
  /** A short account of the drawing for screen readers; the full list is beside the board. */
  label: string;
  describedBy?: string;
  /** False inside a page, where the wheel scrolls the page instead of the paper. */
  wheelPans?: boolean;
  onPointers?(pointers: Pointers | null): void;
  children?: React.ReactNode;
}

/** More pixels than this per CSS pixel cost a weak laptop more than an eye can see. */
const MAX_RATIO = 2;

/**
 * The sheet itself: one canvas for what is on the paper, repainted only when that changes, and one above it for what
 * the hand is doing right now, so a pen line keeps up on a slow machine.
 */
export function BoardSurface({ board, home, label, describedBy, wheelPans = true, onPointers, children }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const sceneCanvas = useRef<HTMLCanvasElement>(null);
  const liveCanvas = useRef<HTMLCanvasElement>(null);
  const [cursor, setCursor] = useState("crosshair");

  useEffect(() => {
    const el = host.current;
    const back = sceneCanvas.current;
    const front = liveCanvas.current;
    const backCtx = back?.getContext("2d");
    const frontCtx = front?.getContext("2d");
    if (!el || !back || !front || !backCtx || !frontCtx) return;

    let palette = readPalette(el);
    let frame = 0;
    let sceneDue = true;
    const features = featureFinder(board);
    const pointers = new Pointers(board, front, wheelPans);
    onPointers?.(pointers);

    const paint = () => {
      frame = 0;
      const { size } = board.state;
      if (!size.w) return;
      const ratio = Math.min(MAX_RATIO, window.devicePixelRatio || 1);
      for (const c of [back, front]) {
        const [w, h] = [Math.round(size.w * ratio), Math.round(size.h * ratio)];
        if (c.width !== w || c.height !== h) {
          c.width = w;
          c.height = h;
          sceneDue = true;
        }
      }
      const scene = makeScene(board, palette, ratio, features());
      if (sceneDue) paintScene(backCtx, scene);
      sceneDue = false;
      frontCtx.setTransform(1, 0, 0, 1, 0, 0);
      frontCtx.clearRect(0, 0, front.width, front.height);
      frontCtx.save();
      pointers.tool.paint?.(frontCtx, scene, board);
      frontCtx.restore();
    };
    board.repaint = (layer) => {
      if (layer === "scene") sceneDue = true;
      frame ||= requestAnimationFrame(paint);
    };

    const measure = () => board.resize({ w: el.clientWidth, h: el.clientHeight }, home);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    const fresh = () => {
      palette = readPalette(el);
      board.repaint("scene");
    };
    const unwatch = watchPalette(fresh);
    void document.fonts?.ready.then(fresh);
    const detach = pointers.attach();
    const sync = () => {
      pointers.sync();
      setCursor(pointers.tool.cursor);
    };
    const unsubscribe = board.subscribe(sync);
    sync();
    return () => {
      cancelAnimationFrame(frame);
      board.repaint = () => {};
      observer.disconnect();
      unwatch();
      detach();
      unsubscribe();
      onPointers?.(null);
    };
    // The board lives as long as this sheet does; `home` is only where it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  return (
    <div ref={host} className="bd-surface">
      <canvas ref={sceneCanvas} className="bd-surface__canvas" aria-hidden />
      <LabelLayer board={board} />
      <canvas ref={liveCanvas} className="bd-surface__canvas bd-surface__live" style={{ cursor }} tabIndex={0} role="img" aria-label={label} aria-describedby={describedBy} />
      {children}
    </div>
  );
}
