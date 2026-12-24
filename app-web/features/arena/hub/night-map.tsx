"use client";

import { useEffect, useRef } from "react";
import { MAP_ASPECT, project } from "@/lib/domain/arena/nigeria";
import type { CityNode } from "@/lib/server/arena/maps";
import { readPalette } from "../scene/builder";
import { prefersStill } from "../scene/city-stage";
import { MapPainter } from "../scene/map-painter";

interface Props {
  cities: CityNode[];
  selected: string;
  onSelect: (topicId: string) => void;
}

/**
 * The map of Nigeria at night. For a mouse or a finger it is the way in; a keyboard and a screen reader use the list
 * of cities below it, which has the same choices in words.
 */
export function NightMap({ cities, selected, onSelect }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<MapPainter | null>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const made = new MapPainter(el, readPalette(el), prefersStill());
    painter.current = made;
    const watch = new ResizeObserver(() => made.resize());
    watch.observe(el);
    return () => {
      watch.disconnect();
      made.destroy();
    };
  }, []);

  useEffect(() => {
    painter.current?.show(cities.map((c) => ({ id: c.topicId, lon: c.city.lon, lat: c.city.lat, light: c.light, open: c.open })));
  }, [cities]);

  return (
    <div className="bo-map" style={{ aspectRatio: MAP_ASPECT }} aria-hidden="true">
      <canvas ref={canvas} className="bo-map__canvas" />
      {cities
        .filter((c) => c.open)
        .map((c) => {
          const { x, y } = project(c.city.lon, c.city.lat);
          return (
            <button
              key={c.topicId}
              type="button"
              tabIndex={-1}
              className="bo-pin"
              data-on={c.topicId === selected || undefined}
              data-side={x > 0.72 ? "left" : undefined}
              data-half={x > 0.5 ? "right" : "left"}
              style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
              onClick={() => onSelect(c.topicId)}
            >
              <span className="bo-pin__label">
                <b>{c.city.name}</b>
                <small>{c.topicName}</small>
              </span>
            </button>
          );
        })}
    </div>
  );
}
