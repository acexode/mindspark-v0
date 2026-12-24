"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "@phosphor-icons/react";
import type { RangeSetting } from "@/lib/domain/labs/engines";
import { deflection, ON_ZERO, PROTECTIVE_OHMS, type BridgeBench as Bench, type Deflection } from "@/lib/domain/simulations/metre-bridge/model";
import { roundTo } from "@/lib/domain/simulations/random";
import { FineSlide } from "../fine-slide";
import { Picks } from "../picks";
import { BridgeApparatus, WIRE } from "./bridge-apparatus";
import { GalvanometerFace } from "./galvanometer";

interface Props {
  bench: Bench;
  jockey: RangeSetting;
  seed: number;
  onRecord: (values: Record<string, number>, row: number) => void;
}

/** How long the jockey stays lifted after it was last moved, ms. */
const SETTLE_MS = 180;

/** Set the box, slide the jockey, and find the one place on the wire where the needle stays on zero. */
export function BridgeBench({ bench, jockey: range, seed, onRecord }: Props) {
  const [known, setKnown] = useState(bench.known[0]);
  const [jockey, setJockey] = useState(range.start);
  const [isProtected, setProtected] = useState(true);
  const [touching, setTouching] = useState(true);
  const lifted = useRef<ReturnType<typeof setTimeout> | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  const dragging = useRef(false);
  useEffect(() => () => void (lifted.current && clearTimeout(lifted.current)), []);

  const move = (cm: number) => {
    const next = roundTo(Math.min(range.max, Math.max(range.min, cm)), 1);
    if (next === jockey) return;
    setJockey(next);
    setTouching(false);
    if (lifted.current) clearTimeout(lifted.current);
    lifted.current = setTimeout(() => setTouching(true), SETTLE_MS);
  };

  const drag = (clientX: number) => {
    const ctm = svg.current?.getScreenCTM();
    if (!ctm || !dragging.current) return;
    move((new DOMPoint(clientX, 0).matrixTransform(ctm.inverse()).x - WIRE.x) / WIRE.perCm);
  };

  const swing = deflection(jockey, known, bench, seed, isProtected);
  const divisions = touching ? swing.divisions : 0;

  return (
    <div className="opt-lab">
      <figure className="lab-apparatus">
        <BridgeApparatus
          ref={svg}
          known={known}
          jockey={jockey}
          touching={touching}
          divisions={divisions}
          isProtected={isProtected}
          onGrip={(e) => {
            dragging.current = true;
            svg.current?.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => drag(e.clientX)}
          onPointerUp={() => (dragging.current = false)}
        />
        <figcaption className="sr-only">
          A metre bridge with {known} ohms in the left gap and the coil X in the right gap. The jockey is {jockey.toFixed(1)} cm from the left end of the wire.
        </figcaption>
      </figure>

      <div className="opt-below">
        <figure className="brg-meter">
          <svg viewBox="-122 -150 244 180" aria-hidden="true"><GalvanometerFace divisions={divisions} /></svg>
          <figcaption>
            <strong aria-live="polite">{touching ? needleWords(swing) : "Jockey lifted"}</strong>
            <label className="brg-switch">
              <input type="checkbox" checked={isProtected} onChange={(e) => setProtected(e.target.checked)} />
              <span>
                Protective resistor in, {PROTECTIVE_OHMS} Ω
                <small>{isProtected ? "The needle moves less. Take it out near balance." : "It is out. The needle now shows a very small current."}</small>
              </span>
            </label>
          </figcaption>
        </figure>

        <div className="lab-controls">
          <Picks legend={<>Resistance box, <i>R</i> in ohms</>} options={bench.known.map((r) => ({ value: r, label: r }))} value={known} onChange={setKnown} />
          <FineSlide label={<>Jockey, <i>l</i> from the left end</>} name="balance length" value={jockey} range={range} onChange={move} hint="Drag the jockey along the wire, or use this. The arrows move it 1 mm." />
          <button type="button" className="btn btn--primary" disabled={!touching} onClick={() => onRecord({ known, balance: jockey }, bench.known.indexOf(known))}>
            <ArrowDown size={18} aria-hidden /> <span>Write <i>R</i> and <i>l</i> in the table</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function needleWords({ divisions, offScale }: Deflection): string {
  const side = divisions > 0 ? "right" : "left";
  if (offScale) return `The needle is hard against its stop on the ${side}`;
  const shown = Math.round(Math.abs(divisions));
  if (Math.abs(divisions) < ON_ZERO) return "The needle stays on zero";
  return `The needle swings ${shown} ${shown === 1 ? "division" : "divisions"} to the ${side}`;
}
