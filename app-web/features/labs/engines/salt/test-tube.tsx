"use client";

import { useId } from "react";
import { seededUniform } from "@/lib/domain/simulations/random";
import type { TubeLook } from "./look";

/** The drawing's own size; place and scale it with a transform on the group around it. */
export const TUBE = { w: 90, h: 296 } as const;
const R = TUBE.w / 2;
const WALL = 3.5;
const FLOOR = TUBE.h - WALL;
const COLUMN = TUBE.h - 34;
/** A place across the tube, from the left wall (0) to the right (1), keeping `edge` px clear of the glass. */
const across = (t: number, edge = 8) => edge + t * (TUBE.w - 2 * edge);

const OUTER = `M0 0 V${TUBE.h - R} A${R} ${R} 0 0 0 ${TUBE.w} ${TUBE.h - R} V0`;
const INNER = `M${WALL} -2 V${TUBE.h - R} A${R - WALL} ${R - WALL} 0 0 0 ${TUBE.w - WALL} ${TUBE.h - R} V-2 Z`;

/**
 * Fixed scatter for grains, blobs, bubbles and drops, 0 to 1, so the drawing never jumps between frames. Whole-number
 * hashing, not Math.sin: the server and the browser must agree to the last digit.
 */
const spread = (i: number, k: number) => Math.round(seededUniform(i * 97 + k, "salt-tube") * 1000) / 1000;

export const chem = (name: string) => `var(--chem-${name})`;

export const levelY = (level: number) => FLOOR - level * COLUMN;

interface Props {
  look: TubeLook;
  /** A precipitate on its way: how far the step has gone and how thick the cloud is. */
  cloud?: { colour: string; amount: number; p: number } | null;
  /** A tube in the rack: no moving parts and fewer details. */
  still?: boolean;
}

/** A test tube with whatever is in it: solution, precipitate, solid, bubbles, fumes, the brown ring. */
export function TestTube({ look, cloud, still }: Props) {
  const id = useId().replace(/:/g, "");
  const surface = levelY(look.level);
  const pptTop = look.ppt ? FLOOR - look.ppt.amount * 118 : FLOOR;
  return (
    <g className="salt-tube">
      <defs>
        <clipPath id={`${id}-in`}>
          <path d={INNER} />
        </clipPath>
        <clipPath id={`${id}-liquid`}>
          <rect x="0" y={surface} width={TUBE.w} height={TUBE.h - surface} />
        </clipPath>
        <linearGradient id={`${id}-round`} x1="0" x2="1">
          <stop offset="0" stopColor={chem("shade")} stopOpacity=".34" />
          <stop offset=".22" stopColor={chem("shade")} stopOpacity=".04" />
          <stop offset=".34" stopColor={chem("shine")} stopOpacity=".3" />
          <stop offset=".6" stopColor={chem("shade")} stopOpacity="0" />
          <stop offset="1" stopColor={chem("shade")} stopOpacity=".3" />
        </linearGradient>
        <filter id={`${id}-soft`} x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="3.2" />
        </filter>
      </defs>

      <path d={`${OUTER} Z`} className="salt-tube__back" />
      <g clipPath={`url(#${id}-in)`}>
        {look.level > 0 && (
          <>
            <rect x="0" y={surface} width={TUBE.w} height={TUBE.h - surface} fill={chem(look.liquid)} opacity={0.22 + look.strength * 0.72} />
            {look.ring > 0 && <Layers ring={look.ring} soft={`${id}-soft`} />}
          </>
        )}
        {look.solid && look.solid.amount > 0.02 && <Solid colour={look.solid.colour} amount={look.solid.amount} />}
        {look.ppt && look.ppt.amount > 0.01 && <Precipitate colour={look.ppt.colour} top={pptTop} gel={look.ppt.kind === "gel"} />}
        <g clipPath={`url(#${id}-liquid)`}>
          {cloud && cloud.amount > 0.01 && (
            <g filter={still ? undefined : `url(#${id}-soft)`} opacity={cloud.amount}>
              {Array.from({ length: 26 }, (_, i) => {
                const depth = (0.04 + spread(i, 1) * 0.96) * Math.min(1, cloud.p * 1.5) * (FLOOR - surface);
                return <ellipse key={i} cx={across(spread(i, 2)) + Math.sin(cloud.p * 7 + i) * 4} cy={surface + depth} rx={9 + spread(i, 3) * 11} ry={5 + spread(i, 4) * 9} fill={chem(cloud.colour)} opacity={0.55 + spread(i, 5) * 0.4} />;
              })}
            </g>
          )}
        </g>
        {look.fumes && look.fumes.amount > 0.02 && (
          <g filter={`url(#${id}-soft)`} opacity={look.fumes.amount}>
            <rect x="0" y="-4" width={TUBE.w} height={(look.level > 0 ? surface : FLOOR - 26) + 4} fill={chem(look.fumes.colour)} opacity=".6" />
            {Array.from({ length: 9 }, (_, i) => (
              <ellipse key={i} cx={across(spread(i, 6), 10)} cy={20 + spread(i, 7) * 200} rx={16 + spread(i, 8) * 12} ry={10 + spread(i, 9) * 12} fill={chem(look.fumes!.colour)} opacity=".45" className={still ? undefined : "salt-fume"} style={{ animationDelay: `${-spread(i, 10) * 4}s` }} />
            ))}
          </g>
        )}
        {look.deposit === "drops" && Array.from({ length: 20 }, (_, i) => {
          const left = i % 2 === 0;
          return <ellipse key={i} cx={left ? 7 + spread(i, 11) * 20 : TUBE.w - 7 - spread(i, 11) * 20} cy={34 + spread(i, 12) * 74} rx={1.5 + spread(i, 13) * 1.8} ry={2 + spread(i, 14) * 3} className="salt-dew" />;
        })}
        {look.deposit === "sublimate" && Array.from({ length: 130 }, (_, i) => (
          <circle key={i} cx={across(spread(i, 15), 5)} cy={58 + (spread(i, 16) + spread(i, 17)) * 34} r={0.9 + spread(i, 18) * 1.7} fill={chem("white")} stroke={chem("white-line")} strokeWidth=".3" />
        ))}
        {look.bubbles > 0.02 && look.level > 0 && !still && <Bubbles surface={surface} amount={look.bubbles} />}
        <rect x="0" y="-4" width={TUBE.w} height={TUBE.h + 8} fill={`url(#${id}-round)`} />
      </g>

      {look.level > 0 && (
        <>
          <ellipse cx={R} cy={surface} rx={R - WALL} ry="6" fill={chem(look.liquid)} opacity={0.25 + look.strength * 0.5} />
          <path d={`M${WALL} ${surface - 1.5} Q${R} ${surface + 11} ${TUBE.w - WALL} ${surface - 1.5}`} className="salt-tube__meniscus" />
        </>
      )}
      <path d={`M14 14 V${TUBE.h - 58}`} className="salt-tube__shine" />
      <path d={`M${TUBE.w - 11} 20 V130`} className="salt-tube__shine salt-tube__shine--thin" />
      <path d={OUTER} className="salt-tube__glass" />
      <ellipse cx={R} cy="0" rx={R + 3} ry="7.5" className="salt-tube__rim" />
    </g>
  );
}

/** Brown ring test: heavy acid below, the solution above, and the ring where they meet. */
function Layers({ ring, soft }: { ring: number; soft: string }) {
  const join = FLOOR - 66;
  return (
    <>
      <rect x="0" y={join} width={TUBE.w} height={FLOOR - join + 4} fill={chem("acid-layer")} />
      <path d={`M0 ${join} Q${R} ${join + 6} ${TUBE.w} ${join}`} className="salt-join" />
      {ring > 0.01 && (
        <g opacity={ring}>
          <rect x="-4" y={join - 7} width={TUBE.w + 8} height="13" fill={chem("ring")} filter={`url(#${soft})`} opacity=".75" />
          <path d={`M0 ${join - 3} Q${R} ${join + 4} ${TUBE.w} ${join - 3} V${join + 2} Q${R} ${join + 9} 0 ${join + 2} Z`} fill={chem("ring")} />
        </g>
      )}
    </>
  );
}

/** A settled precipitate: a lumpy, see-through jelly for the hydroxides, a flat fine powder for the rest. */
function Precipitate({ colour, top, gel }: { colour: string; top: number; gel: boolean }) {
  const depth = FLOOR - top;
  if (!gel) {
    return (
      <g>
        <path d={`M0 ${top + 1} Q${R} ${top + 6} ${TUBE.w} ${top} V${TUBE.h} H0 Z`} fill={chem(colour)} />
        <path d={`M0 ${top + 1} Q${R} ${top + 6} ${TUBE.w} ${top}`} className="salt-settled" />
        {Array.from({ length: 44 }, (_, i) => (
          <circle key={i} cx={across(spread(i, 20), 6)} cy={top + 4 + spread(i, 21) * depth} r={0.7 + spread(i, 22)} className="salt-speck" />
        ))}
        {Array.from({ length: 10 }, (_, i) => (
          <circle key={`f${i}`} cx={across(spread(i, 23))} cy={top - 3 - spread(i, 24) * 18} r={0.8 + spread(i, 25) * 0.8} fill={chem(colour)} opacity=".8" />
        ))}
      </g>
    );
  }
  return (
    <g>
      <rect x="0" y={top + 8} width={TUBE.w} height={depth + 4} fill={chem(colour)} opacity=".94" />
      {Array.from({ length: 11 }, (_, i) => (
        <circle key={i} cx={3 + i * 8.4} cy={top + 9 + spread(i, 26) * 8 - 3} r={8 + spread(i, 27) * 5} fill={chem(colour)} opacity=".94" />
      ))}
      {Array.from({ length: Math.ceil(depth / 4) }, (_, i) => (
        <path key={i} d={`M${across(spread(i, 28) * 0.7)} ${top + 12 + spread(i, 29) * (depth - 12)} q7 ${-6 - spread(i, 30) * 5} ${15 + spread(i, 31) * 10} 1`} className="salt-jelly" />
      ))}
    </g>
  );
}

/** Crystals or powder at the bottom of the tube, taken away from the top as they dissolve. */
function Solid({ colour, amount }: { colour: string; amount: number }) {
  const count = Math.round(66 * amount);
  return (
    <g>
      {Array.from({ length: 66 }, (_, i) => {
        // Filled row by row from the floor of the tube.
        const row = Math.floor(i / 11);
        const half = Math.min(R - 6, 20 + row * 8);
        const x = R + ((i % 11) / 10 - 0.5) * 2 * half + (spread(i, 40) - 0.5) * 5;
        const y = FLOOR - 4 - row * 5.4 - spread(i, 41) * 3;
        const s = 3.8 + spread(i, 42) * 2.8;
        return { x, y, s, turn: spread(i, 43) * 90 };
      })
        .slice(0, count)
        .map((g, i) => (
          <path key={i} d={`M0 ${-g.s} L${g.s} ${-g.s * 0.2} L${g.s * 0.6} ${g.s} L${-g.s * 0.7} ${g.s * 0.8} L${-g.s} ${-g.s * 0.3} Z`} transform={`translate(${g.x} ${g.y}) rotate(${g.turn})`} fill={chem(colour)} className="salt-grain" />
        ))}
    </g>
  );
}

function Bubbles({ surface, amount }: { surface: number; amount: number }) {
  const count = Math.round(34 * amount);
  return (
    <g>
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} cx={across(spread(i, 50), 12)} cy={FLOOR - 6} r={1.3 + spread(i, 51) * 2.3} className="salt-bubble" style={{ ["--rise" as string]: `${surface - FLOOR + 8}px`, animationDuration: `${0.9 + spread(i, 52) * 0.9}s`, animationDelay: `${-spread(i, 53) * 2}s` }} />
      ))}
      {Array.from({ length: Math.round(16 * amount) }, (_, i) => (
        <circle key={`f${i}`} cx={across(spread(i, 54), 7)} cy={surface + 1 - spread(i, 55) * 6} r={1.6 + spread(i, 56) * 2.2} className="salt-foam" />
      ))}
    </g>
  );
}
