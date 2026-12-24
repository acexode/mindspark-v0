"use client";

import { useRef, useState } from "react";
import { ArrowDown, Play, Timer } from "@phosphor-icons/react";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import { period, stopwatchReading, type PendulumBench as Bench } from "@/lib/domain/simulations/pendulum/model";
import { roundToStep } from "@/lib/domain/simulations/random";
import { formatValue, useFrameLoop, useReducedMotion } from "../use-lab-motion";
import { bobRadius, PendulumApparatus, PIVOT, PX_PER_M } from "./pendulum-apparatus";

interface Props {
  bench: Bench;
  length: RangeSetting;
  amplitudeDegrees: number;
  /** Bobs to change between, grams: then the length stays as it is. */
  bobs?: number[];
  seed: number;
  onRecord: (values: Record<string, number>) => void;
}

type Timing = { state: "idle" } | { state: "running"; t: number } | { state: "done"; reading: number };

/** The pendulum on its stand: set the length, release, and time the oscillations with the stopwatch. */
export function PendulumBench({ bench, length: range, amplitudeDegrees, bobs, seed, onRecord }: Props) {
  const reduced = useReducedMotion();
  const [length, setLength] = useState(range.start);
  const [mass, setMass] = useState(bobs?.[0] ?? 50);
  const [timing, setTiming] = useState<Timing>({ state: "idle" });
  const [fast, setFast] = useState(true);
  const runs = useRef(0);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const T = period(length, bench.gravity);
  const n = bench.oscillations;
  const t = timing.state === "running" ? timing.t : 0;
  const angle = timing.state === "running" ? amplitudeDegrees * Math.cos((2 * Math.PI * t) / T) : 0;
  const counted = timing.state === "running" ? Math.min(n, Math.floor(t / T)) : timing.state === "done" ? n : 0;

  const finish = () => {
    const reading = stopwatchReading(length, bench, seed, runs.current);
    runs.current += 1;
    setTiming({ state: "done", reading });
  };

  const clock = useRef(0);
  useFrameLoop(timing.state === "running", (dt) => {
    const next = clock.current + dt * (fast ? 5 : 1);
    if (next >= n * T) finish();
    else {
      clock.current = next;
      setTiming({ state: "running", t: next });
    }
  });

  const changeLength = (value: number) => {
    const next = Math.min(range.max, Math.max(range.min, roundToStep(value, range.step)));
    if (next !== length) {
      setLength(next);
      setTiming({ state: "idle" });
    }
  };

  const release = () => {
    clock.current = 0;
    if (reduced) finish();
    else setTiming({ state: "running", t: 0 });
  };

  const dragTo = (clientY: number) => {
    const el = svg.current;
    const ctm = el?.getScreenCTM();
    if (!el || !ctm) return;
    const point = new DOMPoint(0, clientY).matrixTransform(ctm.inverse());
    changeLength((point.y - PIVOT.y) / PX_PER_M);
  };

  const running = timing.state === "running";
  const shown = timing.state === "done" ? timing.reading : t;

  return (
    <div className="lab-bench lab-bench--pendulum">
      <figure className="lab-apparatus">
        <PendulumApparatus
          ref={svg}
          length={length}
          mass={mass}
          angle={angle}
          range={range}
          draggable={!running && !bobs}
          onPointerDown={(e) => {
            if (running || bobs) return;
            dragging.current = true;
            (e.target as Element).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => dragging.current && dragTo(e.clientY)}
          onPointerUp={() => (dragging.current = false)}
        />
        <figcaption className="sr-only">
          A {bobs ? `${mass} g ` : ""}pendulum bob on a thread {formatValue(length, 2)} m long, hanging from a split cork on a retort stand, beside a metre rule.
        </figcaption>
      </figure>

      <div className="lab-controls">
        {bobs ? (
          <fieldset className="lab-bobs" disabled={running}>
            <legend className="sr-only">Brass bob</legend>
            <span className="lab-bobs__head" aria-hidden>Brass bob</span>
            {bobs.map((m) => (
              <label key={m} data-chosen={m === mass || undefined}>
                <input
                  type="radio"
                  name="bob"
                  checked={m === mass}
                  onChange={() => {
                    setMass(m);
                    setTiming({ state: "idle" });
                  }}
                />
                <svg viewBox="-20 -20 40 40" aria-hidden="true"><circle r={bobRadius(m)} className="lab-bobs__ball" /></svg>
                <span className="num">{m} g</span>
              </label>
            ))}
            <p>The thread stays at {formatValue(length, 2)} m, measured to the centre of each bob.</p>
          </fieldset>
        ) : (
        <label className="lab-slider">
          <span className="lab-slider__head">
            <span>Length of thread, <i>l</i></span>
            <strong className="num">{formatValue(length, 2)} m</strong>
          </span>
          <input type="range" min={range.min} max={range.max} step={range.step} value={length} disabled={running} onChange={(e) => changeLength(Number(e.target.value))} />
          <span className="lab-slider__hint">Drag the bob up or down, or use this slider.</span>
        </label>
        )}

        <div className="lab-watch" role="timer" aria-live="off">
          <Timer size={20} aria-hidden />
          <span className="lab-watch__time num">{formatValue(shown, 2)}<small>s</small></span>
          <span className="lab-watch__count">
            <span className="num">{counted}</span> of {n} oscillations
          </span>
        </div>

        <div className="lab-controls__row">
          <button type="button" className="btn btn--primary" onClick={release} disabled={running}>
            <Play size={18} weight="fill" aria-hidden /> {timing.state === "done" ? "Time it again" : `Release and time ${n} oscillations`}
          </button>
          {!reduced && (
            <div className="segmented lab-speed" role="group" aria-label="Clock speed">
              <button type="button" className="segmented__btn" aria-pressed={!fast} onClick={() => setFast(false)} disabled={running}>Real time</button>
              <button type="button" className="segmented__btn" aria-pressed={fast} onClick={() => setFast(true)} disabled={running}>5× faster</button>
            </div>
          )}
        </div>

        <p className="lab-reading" aria-live="polite">
          {timing.state === "done" ? (
            <>
              The stopwatch reads <strong className="num">{formatValue(timing.reading, 2)} s</strong> for {n} oscillations at <i>l</i> = {formatValue(length, 2)} m.
            </>
          ) : running ? (
            "Counting oscillations. One oscillation is a full swing there and back."
          ) : reduced ? (
            "Animation is off, so the reading appears as soon as you release the bob."
          ) : (
            "Pull the bob aside a little, release it, and the stopwatch starts as it passes the centre."
          )}
        </p>

        <button
          type="button"
          className="btn btn--secondary"
          disabled={timing.state !== "done"}
          onClick={() => timing.state === "done" && onRecord(bobs ? { mass, time: timing.reading } : { length, time: timing.reading })}
        >
          <ArrowDown size={18} aria-hidden /> Write <i>{bobs ? "m" : "l"}</i> and <i>t</i> in the table
        </button>
      </div>
    </div>
  );
}
