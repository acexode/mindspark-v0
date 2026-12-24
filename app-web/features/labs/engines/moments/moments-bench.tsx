"use client";

import { useRef, useState } from "react";
import { ArrowDown } from "@phosphor-icons/react";
import { LAST_MARK, PIVOT_MARK, tilt as restingTilt, type MomentsBench as Bench } from "@/lib/domain/simulations/moments/model";
import { roundTo } from "@/lib/domain/simulations/random";
import { useFrameLoop, useReducedMotion } from "../../use-lab-motion";
import { FineSlide } from "../fine-slide";
import { Picks } from "../picks";
import { EndLoupe } from "./end-loupe";
import { PIVOT, PX_PER_CM, RuleApparatus } from "./rule-apparatus";

interface Props {
  bench: Bench;
  seed: number;
  onRecord: (values: Record<string, number>, row: number) => void;
}

const RANGE = { min: PIVOT_MARK + 2, max: LAST_MARK, step: 0.1, start: 80 };
/** How fast the rule rocks, per second, and how quickly that dies away. */
const ROCK = 8;
const DAMPING = 0.62;
/** Within this many degrees the end of the rule stands on its mark. */
const LEVEL = 0.1;

/** Hang a known mass, slide it until the rule is level, and read the mark it hangs from. */
export function MomentsBench({ bench, seed, onRecord }: Props) {
  const reduced = useReducedMotion();
  const [mass, setMass] = useState(bench.masses[0]);
  const [mark, setMark] = useState(RANGE.start);
  const rest = restingTilt(mark, mass, bench, seed);
  const [swing, setSwing] = useState({ angle: rest, speed: 0 });
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const still = reduced || (Math.abs(swing.angle - rest) < 0.02 && Math.abs(swing.speed) < 0.05);
  const angle = still ? rest : swing.angle;
  useFrameLoop(!still, (dt) =>
    setSwing((s) => {
      let { angle: a, speed: v } = s;
      for (let left = dt; left > 0; left -= 0.01) {
        const step = Math.min(0.01, left);
        v += (-ROCK * ROCK * (a - rest) - 2 * DAMPING * ROCK * v) * step;
        a += v * step;
      }
      return { angle: a, speed: v };
    }),
  );

  const move = (cm: number) => setMark(roundTo(Math.min(RANGE.max, Math.max(RANGE.min, cm)), 1));
  const drag = (clientX: number) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm || !dragging.current) return;
    move(PIVOT_MARK + (new DOMPoint(clientX, 0).matrixTransform(ctm.inverse()).x - PIVOT.x) / PX_PER_CM);
  };

  const words = !still ? "The rule is still rocking" : Math.abs(rest) < LEVEL ? "The rule is level" : `The ${rest > 0 ? "right" : "left"}-hand side goes down${Math.abs(rest) < 0.6 ? " a little" : ""}`;

  return (
    <div className="opt-lab">
      <figure className="lab-apparatus">
        <RuleApparatus
          ref={svg}
          tilt={angle}
          mark={mark}
          mass={mass}
          objectMark={PIVOT_MARK - bench.arm}
          onGrip={(e) => {
            dragging.current = true;
            svg.current?.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => drag(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
        />
        <figcaption className="sr-only">
          A metre rule on a knife edge at its {PIVOT_MARK} cm mark. A stone hangs from the {PIVOT_MARK - bench.arm} cm mark and {mass} g hangs from the {mark.toFixed(1)} cm mark.
        </figcaption>
      </figure>

      <div className="opt-below">
        <figure className="brg-meter mom-end">
          <EndLoupe tilt={angle} />
          <figcaption>
            <strong aria-live="polite">{words}</strong>
            <span>The end of the rule, close up. It is level when its line meets the line on the card.</span>
          </figcaption>
        </figure>

        <div className="lab-controls">
          <Picks legend={<>Mass on the right, <i>m</i> in grams</>} options={bench.masses.map((m) => ({ value: m, label: m }))} value={mass} onChange={setMass} />
          <FineSlide label="Mark it hangs from" name="mark" value={mark} range={RANGE} onChange={move} hint="Drag the mass along the rule, or use this. The arrows move it 1 mm." />
          <button type="button" className="btn btn--primary" disabled={!still} onClick={() => onRecord({ mass, mark }, bench.masses.indexOf(mass))}>
            <ArrowDown size={18} aria-hidden /> <span>Write <i>m</i> and the mark in the table</span>
          </button>
        </div>
      </div>
    </div>
  );
}
