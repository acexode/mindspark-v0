"use client";

import { useRef, useState } from "react";
import { ArrowDown, Minus, Plus } from "@phosphor-icons/react";
import { load, pointer as pointerAt, pointerUnloading, readingFrom, SETTLE_SECONDS, settling, type SpringBench as Bench } from "@/lib/domain/simulations/spring/model";
import { formatValue, useFrameLoop, useReducedMotion } from "../../use-lab-motion";
import { PointerLoupe } from "./pointer-loupe";
import { PX_PER_CM, RULE, SpringApparatus } from "./spring-apparatus";

interface Props {
  bench: Bench;
  /** Grams in each slotted mass, and how many there are. */
  slot: number;
  slots: number;
  /** Read again as the masses come off: the table has a column for each way. */
  unload: boolean;
  seed: number;
  onRecord: (values: Record<string, number>, row?: number) => void;
}

/** Load the hanger, let it settle, bring the eye level with the pointer, and read the rule. */
export function SpringBench({ bench, slot, slots, unload, seed, onRecord }: Props) {
  const reduced = useReducedMotion();
  const [count, setCount] = useState(0);
  const [heaviest, setHeaviest] = useState(0);
  /** The full load has been on, and masses are coming off again. */
  const [back, setBack] = useState(false);
  const [eye, setEye] = useState(22);
  const [move, setMove] = useState<{ from: number; t: number } | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const mass = count * slot;
  const full = unload && count === slots;
  const rest = back ? pointerUnloading(mass, bench, seed) : pointerAt(mass, bench, seed, heaviest * slot);
  const now = move ? settling(move.t, move.from, rest, mass, bench.k) : rest;
  const settled = move === null;
  const reading = readingFrom(eye, rest);
  const level = Math.abs(rest - eye) < 1.5;
  const strained = bench.limit !== null && load(heaviest * slot, bench) > bench.limit;

  useFrameLoop(move !== null, (dt) => setMove((m) => (m && m.t + dt < SETTLE_SECONDS ? { ...m, t: m.t + dt } : null)));

  const change = (next: number) => {
    if (next < 0 || next > slots) return;
    if (!reduced) setMove({ from: now, t: 0 });
    setCount(next);
    setBack(unload && next < count && heaviest === slots);
    setHeaviest((h) => Math.max(h, next));
  };

  const renew = () => {
    if (!reduced) setMove({ from: now, t: 0 });
    setCount(0);
    setHeaviest(0);
  };

  // Each load has its own row, so the reading coming down lands beside the one going up. The full load is read once.
  const record = () => {
    if (!unload) return onRecord({ mass, reading });
    if (back) return onRecord({ mass, unloading: reading }, count);
    return onRecord(full ? { mass, reading, unloading: reading } : { mass, reading }, count);
  };

  const dragEye = (clientY: number) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm || !dragging.current) return;
    const y = new DOMPoint(0, clientY).matrixTransform(ctm.inverse()).y;
    setEye(Math.round(Math.min(RULE.cm, Math.max(0, (y - RULE.top) / PX_PER_CM)) * 2) / 2);
  };

  return (
    <div className="lab-bench">
      <figure className="lab-apparatus">
        <SpringApparatus
          ref={svg}
          pointer={now}
          eye={eye}
          masses={count}
          onGripEye={(e) => {
            dragging.current = true;
            svg.current?.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => dragEye(e.clientY)}
          onPointerUp={() => (dragging.current = false)}
        />
        <figcaption className="sr-only">
          A spring hanging beside a metre rule, with {mass} g on its hanger. Your eye is {level ? "level with" : eye < rest ? "above" : "below"} the pointer.
        </figcaption>
      </figure>

      <div className="lab-controls">
        <div className="spr-load" role="group" aria-label="Slotted masses on the hanger">
          <button type="button" aria-label={`Take off ${slot} g`} disabled={count === 0 || !settled} onClick={() => change(count - 1)}>
            <Minus size={20} weight="bold" aria-hidden />
          </button>
          <p aria-live="polite">
            <span>{!unload ? "On the hanger" : back ? "Unloading" : "Loading"}</span>
            <strong className="num">{mass} g</strong>
          </p>
          <button type="button" aria-label={`Add ${slot} g`} disabled={count === slots || !settled} onClick={() => change(count + 1)}>
            <Plus size={20} weight="bold" aria-hidden />
          </button>
        </div>
        {full && <p className="lab-reading">Every mass is on. Write this reading, then take the masses off one at a time and read the pointer again at each load.</p>}

        <figure className="spr-read">
          <PointerLoupe pointer={now} eye={eye} />
          <figcaption>
            <span>{settled ? "Pointer reads" : "Still moving"}</span>
            <strong className="num">{settled ? `${formatValue(reading, 1)} cm` : "…"}</strong>
            <em>{!settled ? "Wait for it to come to rest." : level ? "The pointer covers its image in the mirror. Your eye is level." : "The pointer and its image in the mirror do not line up. Move your eye."}</em>
          </figcaption>
        </figure>

        <label className="lab-slider">
          <span className="lab-slider__head">
            <span>Eye level</span>
            <output className="num">{formatValue(eye, 1)} cm</output>
          </span>
          <input type="range" min={0} max={RULE.cm} step={0.5} value={eye} onChange={(e) => setEye(Number(e.target.value))} />
          <span className="lab-slider__hint">Drag the eye beside the rule, or use this. Read with your eye level with the pointer.</span>
        </label>

        <div className="lab-controls__row">
          <button type="button" className="btn btn--primary" disabled={!settled} onClick={record}>
            <ArrowDown size={18} aria-hidden /> {!unload ? "Write mass and reading in the table" : back ? "Write the unloading reading" : full ? "Write it in both columns" : "Write mass and loading reading"}
          </button>
          {bench.limit !== null && heaviest > 0 && (
            <button type="button" className="btn btn--secondary" disabled={!settled} onClick={renew}>
              Hang a fresh spring
            </button>
          )}
        </div>
        {strained && count < heaviest && <p className="lab-reading">The spring does not go all the way back. It has been stretched for good, so its readings are no longer those of a fresh spring.</p>}
      </div>
    </div>
  );
}
