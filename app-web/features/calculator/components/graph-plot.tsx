"use client";

import { ArrowsOutCardinal, Minus, Plus } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { sample } from "@/lib/domain/board/graphs/curve";
import type { Feature } from "@/lib/domain/board/graphs/features";
import { multiples, tidy } from "@/lib/domain/board/graphs/ticks";
import { axisStep, slide, zoom, type Curve, type Frame } from "@/lib/domain/calculator/graph";

interface GraphPlotProps {
  /** In their own places, so the second curve keeps its look when the first is empty. */
  curves: Array<Curve | null>;
  points: Feature[];
  frame: Frame;
  angles: boolean;
  onFrame(next: Frame): void;
  onFit(): void;
  label: string;
}

/** The squared paper with the curves on it. Drag to move, wheel or buttons to zoom, point at a curve to read it. */
export function GraphPlot({ curves, points, frame, angles, onFrame, onFit, label }: GraphPlotProps) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 336, h: 200 });
  const [at, setAt] = useState<number | null>(null);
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
  const px = (x: number) => ((x - frame.x0) / (frame.x1 - frame.x0)) * w;
  const py = (y: number) => ((frame.y1 - y) / (frame.y1 - frame.y0)) * h;
  const clamp = (v: number, low: number, high: number) => Math.min(Math.max(v, low), high);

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
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    // A marked point near the pointer is read exactly.
    const near = points.find((p) => Math.abs(px(p.x) - x) < 6);
    setAt(near ? near.x : frame.x0 + (x / w) * (frame.x1 - frame.x0));
  };

  const xs = multiples(frame.x0, frame.x1, axisStep(frame.x1 - frame.x0, w / 58, angles));
  const ys = multiples(frame.y0, frame.y1, axisStep(frame.y1 - frame.y0, h / 34));
  const paths = useMemo(
    () => curves.map((f) => (f ? sample(f, frame.x0, frame.x1, 400, frame.y0, frame.y1) : [])),
    [curves, frame],
  );
  const draw = (run: number[]) => {
    let d = "";
    for (let i = 0; i < run.length; i += 2) d += `${i ? "L" : "M"}${px(run[i]!).toFixed(1)} ${py(run[i + 1]!).toFixed(1)}`;
    return d;
  };
  const axisX = clamp(px(0), 0, w);
  const axisY = clamp(py(0), 0, h);
  const step = (n: number) => (Math.abs(n) < 1 ? 3 : 2);
  const readings = at === null ? [] : curves.flatMap((f, i) => (f && Number.isFinite(f(at)) ? [{ i, y: f(at) }] : []));

  return (
    <div ref={box} className="cal-plot" role="img" aria-label={label} onPointerDown={drag} onPointerMove={point} onPointerLeave={() => setAt(null)}>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
        <g className="cal-plot__grid">
          {xs.map((x) => <line key={x} x1={px(x)} x2={px(x)} y1={0} y2={h} />)}
          {ys.map((y) => <line key={y} y1={py(y)} y2={py(y)} x1={0} x2={w} />)}
        </g>
        <g className="cal-plot__axes">
          <line x1={0} x2={w} y1={axisY} y2={axisY} />
          <line x1={axisX} x2={axisX} y1={0} y2={h} />
        </g>
        {paths.map((runs, i) => runs.map((run, j) => <path key={`${i}-${j}`} className="cal-plot__curve" data-curve={i} d={draw(run)} />))}
        <g className="cal-plot__numbers">
          {xs.filter((x) => x !== 0 && px(x) > 14 && px(x) < w - 14).map((x) => <text key={x} x={px(x)} y={clamp(axisY + 13, 12, h - 5)} textAnchor="middle">{tidy(x, step(x))}{angles && "°"}</text>)}
          {ys.filter((y) => y !== 0 && py(y) > 10 && py(y) < h - 10).map((y) => <text key={y} x={axisX > 34 ? axisX - 5 : axisX + 5} y={py(y) + 4} textAnchor={axisX > 34 ? "end" : "start"}>{tidy(y, step(y))}</text>)}
        </g>
        {points.filter((p) => p.x >= frame.x0 && p.x <= frame.x1 && p.y >= frame.y0 && p.y <= frame.y1).map((p, i) => <circle key={i} className="cal-plot__point" cx={px(p.x)} cy={py(p.y)} r={3.5} />)}
        {at !== null && readings.length > 0 && <line className="cal-plot__at" x1={px(at)} x2={px(at)} y1={0} y2={h} />}
        {at !== null && readings.map(({ i, y }) => <circle key={i} className="cal-plot__here" data-curve={i} cx={px(at)} cy={py(y)} r={4.5} />)}
      </svg>
      {at !== null && readings.length > 0 && (
        <p className="cal-plot__read">
          <i>x</i> = {tidy(at)}
          {readings.map(({ i, y }) => (
            <span key={i}>
              {" "}<i>y</i>{readings.length > 1 && <sub>{i + 1}</sub>} = {tidy(y)}
            </span>
          ))}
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
