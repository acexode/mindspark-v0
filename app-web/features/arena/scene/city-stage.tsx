"use client";

import { forwardRef, useEffect, useRef } from "react";
import { readPalette } from "./builder";
import { CityScene } from "./scene";

interface Props {
  cityId: string;
  versus?: boolean;
  /** Draw one finished picture instead of a live scene. */
  still?: boolean;
  horizon?: number;
  /** Where the light's edge starts, 0 to 1, and how strong the storm is. */
  front?: number;
  storm?: number;
  moon?: boolean;
  className?: string;
}

export function prefersStill(): boolean {
  return document.documentElement.dataset.motion === "reduce" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The canvas a city is drawn on. Decoration only: everything it shows is also said in words beside it. The ref hands
 * out the scene so a battle can tell it what just happened.
 */
export const CityStage = forwardRef<CityScene | null, Props>(function CityStage({ cityId, versus, still, horizon, front, storm, moon, className }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const start = useRef({ front, storm });

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const made = new CityScene(el, { cityId, versus, horizon, moon, palette: readPalette(el), still: still || prefersStill(), front: start.current.front, storm: start.current.storm });
    const give = (scene: CityScene | null) => {
      if (typeof ref === "function") ref(scene);
      else if (ref) ref.current = scene;
    };
    give(made);
    const watch = new ResizeObserver(() => made.resize());
    watch.observe(el);
    return () => {
      watch.disconnect();
      made.destroy();
      give(null);
    };
  }, [cityId, versus, still, horizon, moon, ref]);

  return <canvas ref={canvas} className={className} aria-hidden="true" />;
});
