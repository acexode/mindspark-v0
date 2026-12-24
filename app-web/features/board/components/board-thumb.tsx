"use client";

import { useEffect, useRef } from "react";
import type { CurveReading } from "@/lib/domain/board/graphs/read";
import { boxOfDoc } from "@/lib/domain/board/miniature";
import type { BoardDoc } from "@/lib/domain/board/types";
import { fit } from "@/lib/domain/board/view";
import { BoardStore } from "../engine/board";
import { makeScene } from "../engine/make-scene";
import { paintScene } from "../engine/paint";
import { paintMaths } from "../engine/paint-maths";
import { readPalette, watchPalette } from "../engine/palette";

/** A small picture of a board, painted by the same code as the board itself. Decoration: its name is beside it. */
export function BoardThumb({ doc, readings }: { doc: BoardDoc; readings: Record<string, CurveReading> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const paint = () => {
      const size = { w: el.clientWidth, h: el.clientHeight };
      if (!size.w) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      el.width = Math.round(size.w * ratio);
      el.height = Math.round(size.h * ratio);
      const board = new BoardStore(doc, { readings });
      board.state = { ...board.state, size, view: fit(boxOfDoc(doc, readings), size, 14, 34) };
      const scene = makeScene(board, readPalette(el), ratio, []);
      paintScene(ctx, scene);
      paintMaths(ctx, scene);
    };
    void document.fonts.ready.then(paint);
    const observer = new ResizeObserver(paint);
    observer.observe(el);
    const unwatch = watchPalette(paint);
    return () => {
      observer.disconnect();
      unwatch();
    };
  }, [doc, readings]);
  return <canvas ref={canvas} className="bd-thumb" aria-hidden />;
}
