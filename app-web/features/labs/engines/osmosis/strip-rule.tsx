import { Strip } from "./strip";

/** Pixels to a millimetre, and how much of the rule is drawn. */
const MM = 6;
const SHOWN = 60;
const LEFT = 12;
const TOP = 46;

interface Props {
  tissue: "potato" | "yam";
  percent: number;
  /** The strip's length, drawn to scale. */
  mm: number;
}

/** The strip pulled straight along a millimetre rule, one end at zero. */
export function RuleWithStrip({ tissue, percent, mm }: Props) {
  // The strip draws itself a little longer or shorter by its change in mass; here its length is the measured one.
  const natural = (mm * MM) / (1 + percent / 260);
  return (
    <g>
      <rect x="0" y={TOP} width={LEFT * 2 + SHOWN * MM} height="50" rx="3" className="osm-rule" />
      {Array.from({ length: SHOWN + 1 }, (_, i) => (
        <line key={i} x1={LEFT + i * MM} x2={LEFT + i * MM} y1={TOP} y2={TOP + (i % 10 === 0 ? 20 : i % 5 === 0 ? 15 : 9)} className="osm-rule__tick" data-long={i % 10 === 0 || undefined} />
      ))}
      {Array.from({ length: SHOWN / 10 + 1 }, (_, i) => (
        <text key={i} x={LEFT + i * 10 * MM} y={TOP + 39} textAnchor="middle" className="osm-rule__num">{i * 10}</text>
      ))}
      <g transform={`translate(${LEFT} ${TOP - 15})`}>
        <Strip tissue={tissue} percent={percent} limp={0} length={natural} pose="flat" />
      </g>
    </g>
  );
}

/** The rule close up, with a line dropped from the end of the strip to the scale. */
export function StripRule(props: Props) {
  const end = LEFT + props.mm * MM;
  return (
    <svg viewBox={`-2 6 ${LEFT * 2 + SHOWN * MM + 4} 94`} className="osm-measure__rule" aria-hidden="true">
      <RuleWithStrip {...props} />
      <line x1={end} x2={end} y1="12" y2={TOP + 24} className="osm-rule__mark" />
    </svg>
  );
}
