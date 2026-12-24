import { Burner } from "../salt/burner";

const BENCH = 372;
/** Where the block hangs in the boiling water, how high it is lifted over, and where it rests in the calorimeter. */
const HOT = { x: 168, y: 128 };
const OVER = 34;
const COLD = { x: 516, y: 322 };

/** The block's place, `p` of the way (0 to 1) from the beaker to the calorimeter: up, across and down. */
function blockAt(p: number): { x: number; y: number } {
  const ease = (t: number) => t * t * (3 - 2 * t);
  if (p < 0.3) return { x: HOT.x, y: HOT.y + (OVER - HOT.y) * ease(p / 0.3) };
  if (p < 0.65) return { x: HOT.x + (COLD.x - HOT.x) * ease((p - 0.3) / 0.35), y: OVER };
  return { x: COLD.x, y: OVER + (COLD.y - OVER) * ease((p - 0.65) / 0.35) };
}

interface Props {
  /** How far the block has been moved, 0 to 1. */
  moved: number;
  /** Temperatures of the two thermometers, °C. */
  water: number;
  hot: number;
  stirring: boolean;
}

/** Boiling water on a tripod with the block in it, and the calorimeter, cut open to show the water, with its stirrer and thermometer. */
export function MixtureApparatus({ moved, water, hot, stirring }: Props) {
  const block = blockAt(moved);
  const carried = moved > 0 && moved < 1;
  return (
    <svg viewBox="0 0 760 396" className="lab-svg cal-scene" aria-hidden="true">
      <defs>
        <linearGradient id="cal-copper" x1="0" x2="1">
          <stop offset="0" stopColor="var(--brg-copper-dark)" />
          <stop offset=".25" stopColor="var(--brg-copper-light)" />
          <stop offset=".6" stopColor="var(--lab-copper)" />
          <stop offset="1" stopColor="var(--brg-copper-dark)" />
        </linearGradient>
        <linearGradient id="cal-block" x1="0" x2="1">
          <stop offset="0" stopColor="var(--chem-black)" />
          <stop offset=".32" stopColor="var(--cal-block-light)" />
          <stop offset=".6" stopColor="var(--chem-black)" />
        </linearGradient>
      </defs>
      <rect x="0" y={BENCH} width="760" height="24" className="lab-bench-top" />
      <line x1="0" y1={BENCH} x2="760" y2={BENCH} className="lab-bench-edge" />

      {/* Tripod, gauze, burner and beaker */}
      <path d={`M104 184 L88 ${BENCH} M232 184 L248 ${BENCH}`} className="cal-leg" />
      <g transform={`translate(168 ${BENCH - 90})`}><Burner lit low /></g>
      <rect x="92" y="178" width="152" height="6" rx="2" className="lab-metal-dark" />
      <path d="M110 48 Q104 44 102 46 M110 48 V170 Q110 178 118 178 H218 Q226 178 226 170 V48 Q232 44 234 46" className="cal-glass" />
      <path d="M112 78 H224 V170 Q224 176 218 176 H118 Q112 176 112 170 Z" className="cal-water" />
      <path d="M112 78 q14 -4 28 0 t28 0 t28 0 t28 0" className="lab-meniscus cal-boil" />
      {[[124, 0], [138, 0.5], [152, 0.2], [188, 0.7], [202, 0.3], [214, 0.9]].map(([x, delay]) => (
        <circle key={x} cx={x} cy="166" r="3.4" className="cal-bubble" style={{ animationDelay: `-${delay * 1.6}s` }} />
      ))}
      {[136, 168, 200].map((x, i) => (
        <path key={x} d={`M${x} 40 q-7 -9 0 -17 t0 -17`} className="cal-steam" style={{ animationDelay: `-${i * 0.8}s` }} />
      ))}
      <Thermometer x={212} bulb={160} top={6} temperature={hot} />

      {/* The calorimeter, cut open, on its cork mat */}
      <rect x="430" y="354" width="180" height="18" rx="3" className="lab-cork" />
      <rect x="449" y="262" width="142" height="86" className="cal-water" />
      <line x1="449" x2="591" y1="262" y2="262" className="lab-meniscus" />
      <g className={stirring ? "cal-stirrer is-stirring" : "cal-stirrer"}>
        <path d="M474 150 V318" />
        <path d="M474 318 a42 9 0 0 0 84 0 a42 9 0 0 0 -84 0" />
        <circle cx="474" cy="146" r="6" className="cal-knob" />
      </g>
      <Thermometer x={566} bulb={330} top={70} temperature={water} />
      <Block {...block} rest={carried ? 0 : moved === 0 ? 56 : 222} />
      <path d="M434 224 H449 V344 Q449 347 452 347 H588 Q591 347 591 344 V224 H606 V229 H599 V349 Q599 354 594 354 H446 Q441 354 441 349 V229 H434 Z" className="cal-can" />
      {carried && moved < 0.75 && [-8, 6].map((dx, i) => <circle key={i} cx={block.x + dx} cy={block.y + 34 + i * 7} r="2.2" className="cal-drip" />)}
    </svg>
  );
}

/** The painted block on its thread. The thread runs up to `rest`. */
function Block({ x, y, rest }: { x: number; y: number; rest: number }) {
  return (
    <g>
      <line x1={x} x2={x} y1={Math.min(rest, y - 24)} y2={y - 22} className="lab-thread" />
      <circle cx={x} cy={y - 23} r="3.4" className="cal-ring" />
      <rect x={x - 20} y={y - 20} width="40" height="42" rx="4" fill="url(#cal-block)" className="cal-block" />
      {rest === 56 && <path d={`M100 56 H236`} className="cal-rod" />}
    </g>
  );
}

/** A thermometer from 0 to 110 °C standing on its bulb. */
function Thermometer({ x, bulb, top, temperature }: { x: number; bulb: number; top: number; temperature: number }) {
  const zero = bulb - 16;
  const full = top + 10;
  const y = zero - ((zero - full) * temperature) / 110;
  return (
    <g>
      <rect x={x - 5} y={top} width="10" height={bulb - top} rx="5" className="cal-stem" />
      <line x1={x} x2={x} y1={bulb} y2={y} className="cal-thread" />
      <circle cx={x} cy={bulb} r="6" className="cal-bulb" />
      {Array.from({ length: 12 }, (_, i) => {
        const at = zero - ((zero - full) * i) / 11;
        return <line key={i} x1={x + 1.5} x2={x + 5} y1={at} y2={at} className="cal-tick" />;
      })}
    </g>
  );
}
