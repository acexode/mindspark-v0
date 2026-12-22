"use client";

import { chem, TestTube } from "./test-tube";
import { EMPTY, type TubeLook } from "./look";

/** The small things that come and go on the salt bench: jar, dropper, test papers, lime water, splint, wire, rack. */

/** The unknown in its stoppered jar, with the letter on the label. */
export function Jar({ letter, colour }: { letter: string; colour: string }) {
  return (
    <g>
      <path d="M8 34 Q8 26 18 24 V14 H66 V24 Q76 26 76 34 V108 Q76 116 68 116 H16 Q8 116 8 108 Z" className="salt-jar" />
      <path d="M12 84 Q28 74 42 80 T72 78 V106 Q72 112 66 112 H18 Q12 112 12 106 Z" fill={chem(`solid-${colour}`)} />
      {Array.from({ length: 26 }, (_, i) => (
        <path key={i} d="M-3 -2 L2 -3 L4 1 L0 3 Z" transform={`translate(${16 + ((i * 37) % 54)} ${84 + ((i * 23) % 26)}) rotate(${(i * 47) % 90})`} className="salt-grain" fill={chem(`solid-${colour}`)} />
      ))}
      <rect x="16" y="40" width="52" height="32" rx="3" className="salt-label" />
      <text x="42" y="64" textAnchor="middle" className="salt-label__letter">{letter}</text>
      <path d="M22 2 Q22 -4 28 -4 H56 Q62 -4 62 2 L60 14 H24 Z" className="lab-cork" />
      <path d="M14 38 V104" className="salt-tube__shine" />
    </g>
  );
}

/** A dropper with a rubber teat, its tip at (0, 0). Drops fall `fall` px to the liquid. */
export function Dropper({ colour, pouring, fall, p }: { colour: string; pouring: boolean; fall: number; p: number }) {
  const giving = p > 0.02 && p < (pouring ? 0.62 : 0.6);
  return (
    <g>
      {giving && pouring && <rect x="-1.6" y="0" width="3.2" height={fall} rx="1.6" fill={chem(colour)} opacity=".75" className="salt-pour" />}
      {giving && !pouring && [0, 0.17, 0.34].map((at) => {
        const t = (p - at) / 0.2;
        return t > 0 && t < 1 ? <path key={at} d="M0 -5 C3 -1 4 1.5 4 3.4 A4 4 0 0 1 -4 3.4 C-4 1.5 -3 -1 0 -5 Z" transform={`translate(0 ${4 + t * t * fall})`} className="salt-drip" fill={chem(colour)} /> : null;
      })}
      <path d="M-2.4 0 L-5.5 -16 V-52 H5.5 V-16 L2.4 0 Z" className="salt-jar" />
      <path d={`M-1.6 -1 L-4 -16 V${-46 + p * 22} H4 V-16 L1.6 -1 Z`} fill={chem(colour)} opacity=".7" />
      <path d="M-7 -50 H7 L6 -58 Q12 -66 9 -78 Q6 -88 0 -88 Q-6 -88 -9 -78 Q-12 -66 -6 -58 Z" className="salt-teat" />
    </g>
  );
}

/** A strip of test paper in tweezers, its foot at (0, 0). `turn` runs the colour up the strip. */
export function Paper({ from, to, turn }: { from: string; to: string; turn: number }) {
  const id = `paper-${from}-${to}`;
  return (
    <g>
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
          <stop offset={Math.max(0, turn * 1.2 - 0.2)} stopColor={chem(to)} />
          <stop offset={Math.min(1, turn * 1.2)} stopColor={chem(from)} />
        </linearGradient>
      </defs>
      <rect x="-7" y="-50" width="14" height="50" rx="1.5" fill={`url(#${id})`} className="salt-paper" />
      <path d="M-4 -40 Q14 -52 64 -66 M4 -38 Q22 -46 66 -62" className="salt-tweezers" />
    </g>
  );
}

/** Lime water in a second tube, with the delivery tube bringing the gas over from the first. */
export function LimeWater({ milk, bubbling }: { milk: number; bubbling: boolean }) {
  const look: TubeLook = { ...EMPTY, level: 0.5, liquid: "clear", strength: 0.5 * (1 - milk), bubbles: bubbling ? 0.45 : 0 };
  return (
    <>
      <path d="M216 84 V40 Q216 26 230 26 H404 Q418 26 418 40 V244" className="salt-delivery" />
      <path d="M216 84 V40 Q216 26 230 26 H404 Q418 26 418 40 V244" className="salt-delivery__bore" />
      <path d="M170 62 H262 L256 88 H176 Z" className="lab-cork" />
      <g transform="translate(380 76) scale(.84)">
        <TestTube look={look} cloud={{ colour: "milk", amount: milk, p: 1 }} />
      </g>
    </>
  );
}

/** A glowing splint, its tip at (0, 0). It bursts into flame in oxygen. */
export function Splint({ relit, out }: { relit: number; out: number }) {
  return (
    <g>
      <path d="M0 0 L112 -58 L115 -53 L4 5 Z" className="salt-wood" />
      <path d="M0 0 L16 -8 L19 -2 L4 5 Z" fill={chem("black")} />
      <circle cx="4" cy="1" r="5" fill={chem("ember")} opacity={1 - out} className="salt-ember" />
      {relit > 0.02 && <path d="M4 4 C-10 -8 -2 -24 5 -40 C12 -24 18 -8 4 4 Z" fill={chem("flame-yellow")} opacity={relit} className="salt-flame" />}
      {out > 0.5 && <path d="M4 -6 q-6 -10 0 -18 t0 -18" className="salt-wisp" />}
    </g>
  );
}

/** The nichrome wire in its glass handle, the loop with a little of the salt at (0, 0). */
export function Wire({ colour }: { colour: string }) {
  return (
    <g>
      <path d="M-120 34 L-66 19" className="salt-delivery" />
      <path d="M-120 34 L-66 19" className="salt-delivery__bore" />
      <path d="M-68 19.5 L-5 1.5" className="salt-wire" />
      <circle r="5.5" className="salt-wire" fill="none" />
      <circle r="4" fill={chem(`solid-${colour}`)} />
    </g>
  );
}

export const RACK_GAP = 33;

/** Finished tests stand in the rack, each as it ended. */
export function Rack({ tubes, slots }: { tubes: Array<{ key: string; look: TubeLook }>; slots: number }) {
  const width = slots * RACK_GAP + 14;
  return (
    <g>
      <rect x="0" y="96" width={width} height="12" rx="2" className="salt-wood" />
      <rect x="4" y="22" width="8" height="78" className="salt-wood salt-wood--dark" />
      <rect x={width - 12} y="22" width="8" height="78" className="salt-wood salt-wood--dark" />
      {Array.from({ length: slots }, (_, i) => {
        const tube = tubes[i];
        return (
          <g key={i} transform={`translate(${11 + i * RACK_GAP} 0) scale(.3)`}>
            {tube ? <TestTube look={tube.look} still /> : <ellipse cx="45" cy="98" rx="46" ry="12" className="salt-hole" />}
          </g>
        );
      })}
      <path d={`M0 28 H${width} V42 H0 Z`} className="salt-wood salt-wood--rail" />
    </g>
  );
}
