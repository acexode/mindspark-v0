"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowDown, CaretLeft, CaretRight } from "@phosphor-icons/react";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import { blurDisc, sharpness, type OpticsBench as Bench } from "@/lib/domain/simulations/optics/model";
import { roundTo, roundToStep } from "@/lib/domain/simulations/random";
import { formatValue } from "../../use-lab-motion";
import { OpticsApparatus, places, PX_PER_CM, type Grip } from "./optics-apparatus";
import { ScreenView } from "./screen-view";

interface Props {
  bench: Bench;
  objectDistance: RangeSetting;
  screen: RangeSetting;
  onRecord: (values: Record<string, number>) => void;
}

const LOOKS = {
  sharp: "The edges of the arrow look sharp.",
  nearly: "The arrow is clear, but its edges are a little soft.",
  blurred: "The arrow is blurred.",
  lost: "There is only a patch of light, with no shape in it.",
} as const;

/** Set the object distance, slide the screen until the image is sharp, and read u and v off the rule. */
export function OpticsBench({ bench, objectDistance, screen, onRecord }: Props) {
  const [u, setU] = useState(objectDistance.start);
  const [v, setV] = useState(screen.start);
  const [rays, setRays] = useState(false);
  const [words, setWords] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const grip = useRef<Grip | null>(null);
  const mirror = bench.element === "mirror";
  const piece = mirror ? "mirror" : "lens";

  const clamp = (value: number, range: RangeSetting) => Math.min(range.max, Math.max(range.min, roundTo(roundToStep(value, range.step), 1)));
  const look = LOOKS[sharpness(blurDisc(u, v, bench))];

  const drag = (clientX: number) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm || !grip.current) return;
    const x = new DOMPoint(clientX, 0).matrixTransform(ctm.inverse()).x;
    const at = places(bench, u, v);
    const cm = mirror ? (at.element - x) / PX_PER_CM : (x - (grip.current === "screen" ? at.element : at.lamp)) / PX_PER_CM;
    if (grip.current === "screen") setV(clamp(cm, screen));
    else setU(clamp(cm, objectDistance));
  };

  return (
    <div className="opt-lab">
      <figure className="lab-apparatus">
        <OpticsApparatus
          ref={svg}
          bench={bench}
          u={u}
          v={v}
          rays={rays}
          onGrip={(which) => (e) => {
            grip.current = which;
            svg.current?.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => drag(e.clientX)}
          onPointerUp={() => (grip.current = null)}
        />
        <figcaption className="sr-only">
          An optical bench: a lamp box with a lit arrow, a {mirror ? "concave mirror" : "converging lens"} {formatValue(u, 1)} cm from it, and a screen {formatValue(v, 1)} cm from the {piece}.
        </figcaption>
      </figure>

      <div className="opt-below">
        <figure className="opt-card">
          <ScreenView bench={bench} u={u} v={v} />
          <figcaption>
            <strong>What you see on the screen</strong>
            <span>{words ? look : "Move the screen until the edges of the arrow are as crisp as you can get them."}</span>
            <span className="sr-only" aria-live="polite">{look}</span>
            <span className="opt-toggles">
              <label>
                <input type="checkbox" checked={rays} onChange={(e) => setRays(e.target.checked)} /> Show two rays
              </label>
              <label>
                <input type="checkbox" checked={words} onChange={(e) => setWords(e.target.checked)} /> Describe it in words
              </label>
            </span>
          </figcaption>
        </figure>

        <div className="lab-controls">
          <Slide label={<>Object to {piece}, <i>u</i></>} name="object distance" value={u} range={objectDistance} onChange={(x) => setU(clamp(x, objectDistance))} />
          <Slide label={<>Screen to {piece}, <i>v</i></>} name="screen distance" value={v} range={screen} onChange={(x) => setV(clamp(x, screen))} hint="Go past the sharp place and come back to it, then settle in the middle." />
          <button type="button" className="btn btn--primary" onClick={() => onRecord({ u, v })}>
            <ArrowDown size={18} aria-hidden /> Write <i>u</i> and <i>v</i> in the table
          </button>
        </div>
      </div>
    </div>
  );
}

interface SlideProps {
  label: ReactNode;
  name: string;
  value: number;
  range: RangeSetting;
  hint?: string;
  onChange: (value: number) => void;
}

function Slide({ label, name, value, range, hint, onChange }: SlideProps) {
  return (
    <div className="lab-slider">
      <label className="lab-slider__head" htmlFor={`opt-${name.replace(" ", "-")}`}>
        <span>{label}</span>
        <output className="num">{formatValue(value, 1)} cm</output>
      </label>
      <div className="opt-slide">
        <button type="button" aria-label={`Smaller ${name}`} disabled={value <= range.min} onClick={() => onChange(value - range.step)}>
          <CaretLeft size={16} weight="bold" aria-hidden />
        </button>
        <input id={`opt-${name.replace(" ", "-")}`} type="range" min={range.min} max={range.max} step={range.step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
        <button type="button" aria-label={`Larger ${name}`} disabled={value >= range.max} onClick={() => onChange(value + range.step)}>
          <CaretRight size={16} weight="bold" aria-hidden />
        </button>
      </div>
      {hint && <span className="lab-slider__hint">{hint}</span>}
    </div>
  );
}
