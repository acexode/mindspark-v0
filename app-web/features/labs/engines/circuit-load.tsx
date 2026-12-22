"use client";

import type { Arrangement } from "@/lib/domain/simulations/dc-circuit/model";

/** Where the load sits on the diagram: the wire along the bottom, and how far the pair spreads to either side. */
const Y = 250;

interface Props {
  arrangement: Arrangement;
  /** The resistors under test in ohms, smallest first (R₁, R₂). */
  resistors: number[];
  /** Seconds for the charge dots to go round the main loop; null when no current flows. */
  flowSeconds: number | null;
}

/** The resistor or resistors under test, drawn as they are joined, with the voltmeter across the whole of them. */
export function CircuitLoad({ arrangement, resistors, flowSeconds }: Props) {
  if (arrangement === "parallel") return <Parallel resistors={resistors} flowSeconds={flowSeconds} />;
  const series = arrangement === "series";
  const [left, right] = series ? [104, 326] : [200, 280];
  const mid = (left + right) / 2;
  return (
    <g className="lab-part">
      <path d={`M${left} ${Y} V306 H${mid - 20} M${mid + 20} 306 H${right} V${Y}`} className="lab-wire" />
      {series ? (
        <>
          <Resistor x={122} y={Y} label="R₁" />
          <Resistor x={228} y={Y} label="R₂" />
        </>
      ) : (
        <Resistor x={200} y={Y} label="R" />
      )}
      <Voltmeter x={mid} y={306} />
      <Node x={left} />
      <Node x={right} />
    </g>
  );
}

function Parallel({ resistors, flowSeconds }: Omit<Props, "arrangement">) {
  const [left, right] = [132, 300];
  const mid = (left + right) / 2;
  const [top, bottom] = [Y - 27, Y + 27];
  const branch = (y: number) => `M${right} ${Y} V${y} H${left} V${Y}`;
  // The smaller resistor takes the larger share of the current, so its dots go round faster.
  const conductance = resistors.map((r) => 1 / r);
  const total = conductance.reduce((a, b) => a + b, 0);
  return (
    <g className="lab-part">
      <rect x={left} y={Y - 5} width={right - left} height="10" className="lab-gap" />
      <path d={`${branch(top)} ${branch(bottom)} M${left} ${Y} H${left - 26} V322 H${mid - 20} M${mid + 20} 322 H${right + 26} V${Y} H${right}`} className="lab-wire" />
      {flowSeconds !== null && [top, bottom].map((y, i) => <path key={y} d={branch(y)} className="lab-current" style={{ animationDuration: `${(flowSeconds * total) / (conductance[i] ?? total)}s` }} />)}
      <Resistor x={mid - 40} y={top} label="R₁" />
      <Resistor x={mid - 40} y={bottom} label="R₂" below />
      <Voltmeter x={mid} y={322} />
      <Node x={left} />
      <Node x={right} />
    </g>
  );
}

function Resistor({ x, y, label, below }: { x: number; y: number; label: string; below?: boolean }) {
  return (
    <>
      <rect x={x} y={y - 10} width="80" height="20" rx="2" className="lab-resistor lab-resistor--test" />
      <text x={x + 40} y={below ? y + 5 : y - 17} textAnchor="middle" className="lab-label lab-label--strong">{label}</text>
    </>
  );
}

function Voltmeter({ x, y }: { x: number; y: number }) {
  return (
    <>
      <circle cx={x} cy={y} r="19" className="lab-meter-symbol" />
      <text x={x} y={y + 6} textAnchor="middle" className="lab-meter-letter">V</text>
    </>
  );
}

function Node({ x }: { x: number }) {
  return <circle cx={x} cy={Y} r="3.4" className="lab-node" />;
}
