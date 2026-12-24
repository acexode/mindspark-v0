"use client";

import { useId } from "react";
import type { Drawn } from "@/lib/domain/board/graphs/region";
import type { Graph } from "@/lib/domain/board/graphs/relation";

interface Props {
  drawn: Array<Drawn | null>;
  graphs: Array<Graph | null>;
  unwanted: boolean;
  w: number;
  h: number;
  /** Where the axes cross, so that ruled lines move with the paper. */
  origin: { x: number; y: number };
  path(run: number[]): string;
}

/** The part of the paper that makes every inequality true, tinted; or the parts that do not, ruled over. */
export function GraphRegions({ drawn, graphs, unwanted, w, h, origin, path }: Props) {
  const id = useId().replace(/[^\w-]/g, "");
  const areas = drawn.flatMap((made, i) => (made && graphs[i]?.op ? [{ i, d: made.areas.map((a) => `${path(a)}Z`).join("") }] : []));
  if (!areas.length) return null;
  if (unwanted) {
    return (
      <g className="cal-plot__ruled">
        {areas.map(({ i, d }) => (
          <g key={i}>
            <pattern id={`${id}r${i}`} width={7} height={7} patternUnits="userSpaceOnUse" patternTransform={`translate(${origin.x} ${origin.y}) rotate(${i ? -45 : 45})`}>
              <line x1={0} x2={0} y1={0} y2={7} data-curve={i} />
            </pattern>
            <path d={`${d}M0 0H${w}V${h}H0Z`} fillRule="evenodd" fill={`url(#${id}r${i})`} />
          </g>
        ))}
      </g>
    );
  }
  const tint = <rect className="cal-plot__region" data-both={areas.length > 1 || undefined} data-curve={areas[0]!.i} width={w} height={h} />;
  return (
    <>
      {areas.map(({ i, d }) => (
        <clipPath key={i} id={`${id}c${i}`}>
          <path d={d} clipRule="evenodd" />
        </clipPath>
      ))}
      {areas.reduce((inside, { i }) => <g clipPath={`url(#${id}c${i})`}>{inside}</g>, tint)}
    </>
  );
}
