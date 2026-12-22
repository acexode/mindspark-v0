"use client";

import { useRef, useState } from "react";
import { ArrowDown, Power } from "@phosphor-icons/react";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import { readMeters, type CircuitBench as Bench } from "@/lib/domain/simulations/dc-circuit/model";
import { decimalsOf, roundToStep } from "@/lib/domain/simulations/random";
import { formatValue, useReducedMotion } from "../use-lab-motion";
import { AnalogMeter } from "./analog-meter";
import { CircuitDiagram, RHEOSTAT } from "./circuit-diagram";

interface Props {
  bench: Bench;
  rheostat: RangeSetting;
  seed: number;
  onRecord: (values: Record<string, number>) => void;
}

const LOAD_WORDS = {
  single: "the resistor R, with a voltmeter across R.",
  series: "two resistors, R₁ then R₂, end to end, with a voltmeter across both.",
  parallel: "two resistors, R₁ and R₂, side by side, with a voltmeter across the pair.",
} as const;

/** Close the key, slide the rheostat, read the two meters. */
export function CircuitBench({ bench, rheostat: range, seed, onRecord }: Props) {
  const reduced = useReducedMotion();
  const [closed, setClosed] = useState(false);
  const [setting, setSetting] = useState(range.start);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);

  const meters = readMeters(bench, setting, seed, closed);
  const fraction = (setting - range.min) / (range.max - range.min);
  const flowSeconds = closed && !reduced && meters.current > 0 ? Math.min(12, 1.6 / meters.current) : null;

  const changeSetting = (value: number) => setSetting(Math.min(range.max, Math.max(range.min, roundToStep(value, range.step))));

  const dragTo = (clientY: number) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm) return;
    const y = new DOMPoint(0, clientY).matrixTransform(ctm.inverse()).y;
    const f = (y - RHEOSTAT.top) / (RHEOSTAT.bottom - RHEOSTAT.top);
    changeSetting(range.min + Math.min(1, Math.max(0, f)) * (range.max - range.min));
  };

  return (
    <div className="lab-bench lab-bench--circuit">
      <figure className="lab-apparatus lab-apparatus--wide">
        <CircuitDiagram
          ref={svg}
          closed={closed}
          emf={bench.emf}
          arrangement={bench.arrangement}
          resistors={[...bench.resistors].sort((a, b) => a - b)}
          fraction={fraction}
          flowSeconds={flowSeconds}
          onPointerDown={(e) => {
            dragging.current = true;
            (e.target as Element).setPointerCapture?.(e.pointerId);
            dragTo(e.clientY);
          }}
          onPointerMove={(e) => dragging.current && dragTo(e.clientY)}
          onPointerUp={() => (dragging.current = false)}
        />
        <figcaption className="sr-only">
          Circuit diagram: a {formatValue(bench.emf, 1)} V supply, a key ({closed ? "closed" : "open"}), a rheostat and an ammeter in series with {LOAD_WORDS[bench.arrangement]}
        </figcaption>
      </figure>

      <div className="lab-meters">
        <AnalogMeter symbol="A" name="Ammeter" value={meters.current} max={bench.ammeter.max} step={bench.ammeter.step} unit="A" />
        <AnalogMeter symbol="V" name="Voltmeter" value={meters.pd} max={bench.voltmeter.max} step={bench.voltmeter.step} unit="V" />
      </div>

      <div className="lab-controls">
        <div className="lab-controls__row">
          <button type="button" className={`btn ${closed ? "btn--secondary" : "btn--primary"}`} aria-pressed={closed} onClick={() => setClosed((c) => !c)}>
            <Power size={18} weight="bold" aria-hidden /> {closed ? "Open the key" : "Close the key"}
          </button>
        </div>

        <label className="lab-slider">
          <span className="lab-slider__head">
            <span>Rheostat in use</span>
            <output className="num">{formatValue(setting, 1)} Ω</output>
          </span>
          <input type="range" min={range.min} max={range.max} step={range.step} value={setting} onChange={(e) => changeSetting(Number(e.target.value))} />
          <span className="lab-slider__hint">Drag the rheostat&apos;s slider on the diagram, or use this. More resistance in use, less current.</span>
        </label>

        <p className="lab-reading" aria-live="polite">
          {closed ? (
            <>
              The ammeter reads <strong className="num">{formatValue(meters.current, decimalsOf(bench.ammeter.step))} A</strong> and the voltmeter <strong className="num">{formatValue(meters.pd, decimalsOf(bench.voltmeter.step))} V</strong>.
            </>
          ) : (
            "Close the key to let a current flow. Open it again between readings so the resistors do not warm up."
          )}
        </p>

        <button type="button" className="btn btn--secondary" disabled={!closed} onClick={() => onRecord({ current: meters.current, pd: meters.pd })}>
          <ArrowDown size={18} aria-hidden /> Write <i>I</i> and <i>V</i> in the table
        </button>
      </div>
    </div>
  );
}
