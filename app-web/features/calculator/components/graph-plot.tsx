"use client";

import { ArrowsOutCardinal, Minus, Plus } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import type { Feature } from "@/lib/domain/board/graphs/features";
import { drawGraph, lengthTo } from "@/lib/domain/board/graphs/region";
import { holds, isStrict, type Graph } from "@/lib/domain/board/graphs/relation";
import { multiples, tidy } from "@/lib/domain/board/graphs/ticks";
import { axisStep, slide, square, zoom, type Frame } from "@/lib/domain/calculator/graph";
import { GraphRegions } from "./graph-regions";

/** To the nearest number worth reading out at this zoom: 0.5, not 0.4837. Marked points keep their own. */
function tidyPlace(n: number, scale: number): number {
  const step = [0.01, 0.05, 0.1, 0.5, 1, 5, 10, 50].find((s) => s * scale >= 6) ?? 100;
  const near = Math.round(n / step) * step;
  return Math.abs(n - near) < 1e-9 ? n : Number(near.toFixed(2));
}

interface GraphPlotProps {
  /** In their own places, so the second graph keeps its look when the first is empty. */
  graphs: Array<Graph | null>;
  points: Feature[];
  frame: Frame;
  angles: boolean;
  unwanted: boolean;
  onFrame(next: Frame): void;
  onFit(): void;
  /** The size of the paper, whenever it changes. */
  onSize(w: number, h: number): void;
  label: string;
}

/** The squared paper with the graphs on it. Drag to move, wheel or buttons to zoom, point at a place to read it. */
export function GraphPlot({ graphs, points, frame: asked, angles, unwanted, onFrame, onFit, onSize, label }: GraphPlotProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 336, h: 200 });
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const frame = useMemo(() => square(asked, graphs.filter((g) => g !== null), size.w, size.h), [asked, graphs, size]);
  const latest = useRef({ frame, onFrame });
  latest.current = { frame, onFrame };

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: Math.max(el.clientWidth, 80), h: Math.max(el.clientHeight, 80) });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const f = latest.current.frame;
      latest.current.onFrame(zoom(f, e.deltaY > 0 ? 1.15 : 1 / 1.15, f.x0 + ((e.clientX - r.left) / r.width) * (f.x1 - f.x0), f.y1 - ((e.clientY - r.top) / r.height) * (f.y1 - f.y0)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      watch.disconnect();
      el.removeEventListener("wheel", onWheel);
    };
  }, []);

  const { w, h } = size;
  useEffect(() => onSize(w, h), [onSize, w, h]);
  const px = (x: number) => ((x - frame.x0) / (frame.x1 - frame.x0)) * w;
  const py = (y: number) => ((frame.y1 - y) / (frame.y1 - frame.y0)) * h;
  const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

  const shaded = graphs.filter((g) => g !== null).filter((g) => g.op);
  const asksPlace = graphs.some((g) => g && (g.op || g.k !== "fn"));

  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest("button"))) return;
    const el = e.currentTarget;
    const start = { x: e.clientX, y: e.clientY, frame };
    el.setPointerCapture(e.pointerId);
    const move = (m: globalThis.PointerEvent) => {
      const f = start.frame;
      setAt(null);
      onFrame(slide(f, (-(m.clientX - start.x) / w) * (f.x1 - f.x0), ((m.clientY - start.y) / h) * (f.y1 - f.y0)));
    };
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };
  const point = (e: PointerEvent<HTMLDivElement>) => {
    if (e.buttons) return;
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    // A marked point near the pointer is read exactly.
    const near = points.find((p) => Math.abs(px(p.x) - x) < 6 && (asksPlace ? Math.abs(py(p.y) - y) < 8 : true));
    setAt(near ?? { x: frame.x0 + (x / w) * (frame.x1 - frame.x0), y: frame.y1 - (y / h) * (frame.y1 - frame.y0) });
  };

  const xs = multiples(frame.x0, frame.x1, axisStep(frame.x1 - frame.x0, w / 58, angles));
  const ys = multiples(frame.y0, frame.y1, axisStep(frame.y1 - frame.y0, h / 34));
  const drawn = useMemo(() => graphs.map((g) => (g ? drawGraph(g, frame, w, h) : null)), [graphs, frame, w, h]);
  const draw = (run: number[]) => {
    let d = "";
    for (let i = 0; i < run.length; i += 2) d += `${i ? "L" : "M"}${px(run[i]!).toFixed(1)} ${py(run[i + 1]!).toFixed(1)}`;
    return d;
  };
  /** Dashed for < and >. With no inequality about, dashes only tell the second graph from the first. */
  const dashes = (g: Graph, i: number, run: number[]) => {
    if (shaded.length ? !g.op || !isStrict(g.op) : i !== 1) return {};
    const from = g.k === "fn" ? lengthTo(g.f, run[0]!, w / (frame.x1 - frame.x0), h / (frame.y1 - frame.y0)) : g.k === "up" ? h - py(0) : 0;
    return { strokeDasharray: "7 5", strokeDashoffset: from };
  };
  const axisX = clamp(px(0), 0, w);
  const axisY = clamp(py(0), 0, h);
  const step = (n: number) => (Math.abs(n) < 1 ? 3 : 2);
  // With an inequality or a circle on the paper it is the place that is read; with curves alone, their heights there.
  const place = at && asksPlace ? { x: tidyPlace(at.x, w / (frame.x1 - frame.x0)), y: tidyPlace(at.y, h / (frame.y1 - frame.y0)) } : null;
  const fits = place && shaded.length ? shaded.every((g) => holds(g, place.x, place.y)) : null;
  const readings = at === null || place ? [] : graphs.flatMap((g, i) => (g?.k === "fn" && Number.isFinite(g.f(at.x)) ? [{ i, y: g.f(at.x) }] : []));

  return (
    <div ref={box} className="cal-plot" role="img" aria-label={label} onPointerDown={drag} onPointerMove={point} onPointerLeave={() => setAt(null)}>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
        <g className="cal-plot__grid">
          {xs.map((x) => <line key={x} x1={px(x)} x2={px(x)} y1={0} y2={h} />)}
          {ys.map((y) => <line key={y} y1={py(y)} y2={py(y)} x1={0} x2={w} />)}
        </g>
        <GraphRegions drawn={drawn} graphs={graphs} unwanted={unwanted} w={w} h={h} origin={{ x: px(0), y: py(0) }} path={draw} />
        <g className="cal-plot__axes">
          <line x1={0} x2={w} y1={axisY} y2={axisY} />
          <line x1={axisX} x2={axisX} y1={0} y2={h} />
        </g>
        {drawn.map((made, i) => made?.lines.map((run, j) => <path key={`${i}-${j}`} className="cal-plot__curve" data-curve={i} {...dashes(graphs[i]!, i, run)} d={draw(run)} />))}
        <g className="cal-plot__numbers">
          {xs.filter((x) => x !== 0 && px(x) > 14 && px(x) < w - 14).map((x) => <text key={x} x={px(x)} y={clamp(axisY + 13, 12, h - 5)} textAnchor="middle">{tidy(x, step(x))}{angles && "°"}</text>)}
          {ys.filter((y) => y !== 0 && py(y) > 10 && py(y) < h - 10).map((y) => <text key={y} x={axisX > 34 ? axisX - 5 : axisX + 5} y={py(y) + 4} textAnchor={axisX > 34 ? "end" : "start"}>{tidy(y, step(y))}</text>)}
        </g>
        {points.filter((p) => p.x >= frame.x0 && p.x <= frame.x1 && p.y >= frame.y0 && p.y <= frame.y1).map((p, i) => <circle key={i} className="cal-plot__point" cx={px(p.x)} cy={py(p.y)} r={3.5} />)}
        {at !== null && readings.length > 0 && <line className="cal-plot__at" x1={px(at.x)} x2={px(at.x)} y1={0} y2={h} />}
        {at !== null && readings.map(({ i, y }) => <circle key={i} className="cal-plot__here" data-curve={i} cx={px(at.x)} cy={py(y)} r={4.5} />)}
        {place && <circle className="cal-plot__here" data-fits={fits ?? undefined} cx={px(place.x)} cy={py(place.y)} r={4.5} />}
      </svg>
      {at !== null && readings.length > 0 && (
        <p className="cal-plot__read">
          <i>x</i> = {tidy(at.x)}
          {readings.map(({ i, y }) => (
            <span key={i}>
              {" "}<i>y</i>{readings.length > 1 && <sub>{i + 1}</sub>} = {tidy(y)}
            </span>
          ))}
        </p>
      )}
      {place && (
        <p className="cal-plot__read">
          ({tidy(place.x)}, {tidy(place.y)}){fits !== null && <b> {fits ? "fits" : "doesn’t fit"}</b>}
        </p>
      )}
      <div className="cal-plot__zoom">
        <button type="button" aria-label="Zoom in" title="Zoom in" onClick={() => onFrame(zoom(frame, 1 / 1.4))}><Plus size={16} aria-hidden /></button>
        <button type="button" aria-label="Zoom out" title="Zoom out" onClick={() => onFrame(zoom(frame, 1.4))}><Minus size={16} aria-hidden /></button>
        <button type="button" aria-label="Fit the graph" title="Fit the graph" onClick={onFit}><ArrowsOutCardinal size={16} aria-hidden /></button>
      </div>
    </div>
  );
}
