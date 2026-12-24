"use client";

import type { Salt } from "@/lib/domain/simulations/salt-analysis/ions";
import { observe, testOf, type StepId } from "@/lib/domain/simulations/salt-analysis/reactions";
import { Burner } from "./burner";
import { blend, cloudAt, smooth, type TubeLook } from "./look";
import { Dropper, Jar, LimeWater, Paper, Rack, RACK_GAP, Splint, Wire } from "./salt-props";
import { levelY, TestTube, TUBE } from "./test-tube";

/** What each step pours in, and how. */
const ADDS: Partial<Record<StepId, { colour: string; pouring: boolean }>> = {
  "water.shake": { colour: "clear", pouring: true }, "water.acid": { colour: "clear", pouring: true },
  "naoh.drops": { colour: "clear", pouring: false }, "naoh.excess": { colour: "clear", pouring: true },
  "ammonia.drops": { colour: "clear", pouring: false }, "ammonia.excess": { colour: "clear", pouring: true },
  "acid.add": { colour: "clear", pouring: true },
  "barium.add": { colour: "clear", pouring: false }, "barium.acid": { colour: "clear", pouring: true },
  "silver.add": { colour: "clear", pouring: false }, "silver.acid": { colour: "clear", pouring: true }, "silver.ammonia": { colour: "clear", pouring: true },
  "iodide.add": { colour: "clear", pouring: false },
  "ring.add": { colour: "acid-layer", pouring: true },
};
const HEATED: Readonly<Partial<Record<StepId, "low" | "high">>> = { "naoh.warm": "low", "acid.warm": "low", "iodide.warm": "low", "heat.strong": "high", "heat.litmus": "high", "heat.splint": "high" };
const FLAME_TINT: Record<string, string> = { "flame-green": "flame-cu", "flame-brick": "flame-ca", "flame-pale": "flame-pb", "flame-yellow": "flame-yellow", "flame-lilac": "flame-k" };

const TUBE_AT = { x: 171, y: 78 } as const;
/** The middle of the tube, where drops fall and the flame burns. */
const MID = TUBE_AT.x + TUBE.w / 2;
const BENCH = 470;

interface Props {
  salt: Salt;
  letter: string;
  /** The step on show, and how far it has gone (1 = finished). Null before the first step. */
  step: StepId | null;
  p: number;
  before: TubeLook;
  after: TubeLook;
  rack: Array<{ key: string; look: TubeLook }>;
  slots: number;
}

/** The salt bench: the jar, one tube in hand over the bench, whatever is being done to it, and the rack of finished tubes. */
export function SaltApparatus({ salt, letter, step, p, before, after, rack, slots }: Props) {
  const look = blend(before, after, p);
  const cloud = step ? cloudAt(before, after, p) : null;
  const adds = step ? ADDS[step] : undefined;
  // The flame is taken away for the last part of a step that ends with the tube cooling.
  const heat = step && !(step === "iodide.warm" && p > 0.55) ? HEATED[step] : undefined;
  const flameTest = step !== null && testOf(step) === "flame";
  const seen = step ? observe(step, salt) : null;
  const act = smooth(p, 0.35, 0.95);
  const wobble = step === "water.shake" && p > 0.3 && p < 0.95 ? Math.sin(p * 46) * 5 : 0;
  const fall = levelY(look.level) + 24;

  return (
    <svg viewBox="0 0 560 492" className="lab-svg salt-scene" aria-hidden="true">
      <rect x="0" y={BENCH} width="560" height="22" className="lab-bench-top" />
      <line x1="0" y1={BENCH} x2="560" y2={BENCH} className="lab-bench-edge" />
      <ellipse cx="62" cy={BENCH} rx="50" ry="4" className="salt-shadow" />
      <g transform={`translate(20 ${BENCH - 116})`}>
        <Jar letter={letter} colour={salt.colour} />
      </g>
      <g transform={`translate(${552 - slots * RACK_GAP - 14} ${BENCH - 108})`}>
        <Rack tubes={rack} slots={slots} />
      </g>

      {flameTest ? (
        <>
          <g transform={`translate(${MID} ${BENCH - 90})`}>
            <Burner lit tint={seen && p > 0.3 ? FLAME_TINT[seen] : null} />
          </g>
          <g transform={`translate(${MID - 46 * (1 - smooth(p, 0, 0.3))} ${BENCH - 134})`}>
            <Wire colour={salt.colour} />
          </g>
        </>
      ) : (
        <>
          {heat && (
            <g transform={`translate(${MID} ${BENCH - 60}) scale(.67)`}>
              <Burner lit wide low={heat === "low"} />
            </g>
          )}
          <g transform={`rotate(${wobble} ${MID} 130)`}>
            <g transform={`translate(${TUBE_AT.x} ${TUBE_AT.y})`}>
              <TestTube look={look} cloud={cloud ? { ...cloud, p } : null} />
            </g>
            {look.fumes && look.fumes.amount > 0.3 && <Plume colour={look.fumes.colour} amount={look.fumes.amount} />}
            <Holder />
          </g>
          {adds && p > 0 && p < 0.72 && (
            <g transform={`translate(${MID} ${TUBE_AT.y - 5}) scale(.82)`} opacity={1 - smooth(p, 0.62, 0.72)}>
              <Dropper colour={adds.colour} pouring={adds.pouring} fall={(fall - 16) / 0.82} p={smooth(p, 0, 0.62)} />
            </g>
          )}
          {step === "acid.limewater" && <LimeWater milk={seen === "milky" ? act : 0} bubbling />}
          {step === "naoh.warm" && <PaperAt x={MID + 16} from="litmus-red" to={seen === "litmus-blue" ? "litmus-blue" : "litmus-red"} turn={act} />}
          {step === "acid.dichromate" && <PaperAt x={MID + 8} from="dichromate" to={seen === "dichromate-green" ? "chromium" : "dichromate"} turn={act} />}
          {step === "heat.litmus" && (
            <>
              <PaperAt x={MID + 20} from="litmus-red" to={seen === "litmus-to-blue" ? "litmus-blue" : "litmus-red"} turn={act} />
              <PaperAt x={MID - 12} from="litmus-blue" to={seen === "litmus-to-red" ? "litmus-red" : "litmus-blue"} turn={act} />
            </>
          )}
          {step === "heat.splint" && (
            <g transform={`translate(${MID + 2 + 40 * (1 - smooth(p, 0, 0.3))} ${TUBE_AT.y + 8 - 24 * (1 - smooth(p, 0, 0.3))})`}>
              <Splint relit={seen === "relights" ? act : 0} out={seen === "goes-out" ? act : 0} />
            </g>
          )}
        </>
      )}
    </svg>
  );
}

function PaperAt({ x, from, to, turn }: { x: number; from: string; to: string; turn: number }) {
  return (
    <g transform={`translate(${x} ${TUBE_AT.y + 6})`}>
      <Paper from={from} to={to} turn={from === to ? 0 : turn} />
    </g>
  );
}

/** The wooden test-tube holder, its jaws round the tube. */
function Holder() {
  return (
    <g>
      <path d="M56 150 L164 136 V149 L58 166 Z" className="salt-wood" />
      <path d="M163 133 H267 Q274 133 274 140 V146 Q274 153 267 153 H163 Z" className="salt-wood" />
      <path d="M163 143 H272" className="salt-grainline" />
      <circle cx="160" cy="143" r="4" className="salt-steel" />
    </g>
  );
}

function Plume({ colour, amount }: { colour: string; amount: number }) {
  return (
    <g className="salt-plume" opacity={amount * 0.8}>
      {[0, 1, 2, 3, 4].map((i) => (
        <ellipse key={i} cx={MID + Math.sin(i * 2.1) * 12} cy={TUBE_AT.y - 8} rx={15 + i * 3} ry={12 + i * 2} fill={`var(--chem-${colour})`} style={{ animationDelay: `${i * -0.9}s` }} />
      ))}
    </g>
  );
}
