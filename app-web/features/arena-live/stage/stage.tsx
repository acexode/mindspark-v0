"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, type RefObject } from "react";
import { prefersStill } from "@/features/arena/scene/city-stage";
import type { LiveView } from "@/lib/domain/arena-live/live-view";
import type { WorldUi } from "../worlds/ui";
import { readTokens } from "./paint";
import type { StageScene } from "./types";

const FRAME_MS = 1000 / 40;
/** A frame that takes longer than this to draw is too much for the machine: the picture is made a little coarser. */
const SLOW_MS = 26;
const SLOW_FRAMES = 24;
const COARSEST = 0.6;

interface Props {
  world: WorldUi;
  view: LiveView;
  /** The element that marks the free part of the screen; without it, the whole canvas. */
  focus?: RefObject<HTMLElement | null>;
  poster?: boolean;
  still?: boolean;
  /** A big screen at the front of a room. */
  big?: boolean;
  className?: string;
  /** Clicks on things in the scene (worlds that have them). */
  onPick?: (spot: string) => void;
}

/** The canvas a live world is drawn on: size, frame loop and events. The drawing itself is the world's scene. */
export const Stage = forwardRef<StageScene | null, Props>(function Stage({ world, view, focus, poster = false, still = false, big = false, className, onPick }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<StageScene | null>(null);
  const latest = useRef({ view, offset: 0, seen: view.eventCount });
  const redraw = useRef<() => void>(() => undefined);
  useImperativeHandle<StageScene | null, StageScene | null>(ref, () => scene.current, []);

  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const stop = still || prefersStill();
    const made = world.scene({ palette: readTokens(el, world.tokens), view: latest.current.view, still: stop, poster });
    scene.current = made;
    const clock = () => Date.now() + latest.current.offset;
    let scale = 1;
    let sized = false;
    let finest = Math.min(1.5, window.devicePixelRatio || 1);
    let slow = 0;

    const draw = () => {
      if (!sized) return;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      made.draw(ctx);
    };
    const size = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      scale = finest;
      el.width = Math.round(w * scale);
      el.height = Math.round(h * scale);
      const base = el.getBoundingClientRect();
      const box = focus?.current?.getBoundingClientRect();
      made.resize({ w, h, scale, type: big ? Math.max(1, Math.min(3, h / 560)) : 1, focus: box ? { x: box.left - base.left, y: box.top - base.top, w: box.width, h: box.height } : { x: 0, y: 0, w, h } });
      made.update(latest.current.view);
      if (!sized || stop) made.settle(clock());
      sized = true;
      draw();
    };
    redraw.current = () => {
      if (stop && sized) made.settle(clock());
      if (stop) draw();
    };

    size();
    const watch = new ResizeObserver(size);
    watch.observe(el);
    if (focus?.current) watch.observe(focus.current);

    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < FRAME_MS - 2) return;
      const dt = last ? Math.min(0.1, (t - last) / 1000) : 0;
      last = t;
      if (!sized) return size();
      const began = performance.now();
      made.step(dt, clock());
      draw();
      slow = Math.max(0, slow + (performance.now() - began > SLOW_MS ? 1 : -1));
      if (slow >= SLOW_FRAMES && finest > COARSEST) {
        finest = Math.max(COARSEST, finest * 0.75);
        slow = 0;
        size();
      }
    };
    if (!stop) raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      scene.current = null;
    };
  }, [world, poster, still, big, focus]);

  useEffect(() => {
    const now = latest.current;
    const fresh = view.feed.filter((e) => e.n > now.seen);
    latest.current = { view, offset: view.now - Date.now(), seen: view.eventCount };
    const made = scene.current;
    if (!made) return;
    made.update(view);
    for (const e of fresh) made.event(e, view);
    redraw.current();
  }, [view]);

  const at = (e: React.MouseEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return scene.current?.pick?.(e.clientX - box.left, e.clientY - box.top) ?? null;
  };
  return (
    <canvas
      ref={canvas}
      className={className}
      aria-hidden="true"
      onClick={onPick && ((e) => {
        const spot = at(e);
        if (spot) onPick(spot);
      })}
      onMouseMove={onPick && ((e) => {
        const spot = at(e);
        scene.current?.hover?.(spot);
        canvas.current!.style.cursor = spot ? "pointer" : "";
        redraw.current();
      })}
      onMouseLeave={onPick && (() => scene.current?.hover?.(null))}
    />
  );
});
