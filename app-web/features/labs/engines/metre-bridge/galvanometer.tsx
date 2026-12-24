import { DIVISIONS } from "@/lib/domain/simulations/metre-bridge/model";

/** Degrees the needle turns for one division, and the arc it swings through. */
const PER_DIVISION = 1.5;
const at = (division: number, r: number) => {
  const a = ((division * PER_DIVISION - 90) * Math.PI) / 180;
  return { x: r * Math.cos(a), y: r * Math.sin(a) };
};

/** A centre-zero galvanometer's face, drawn about the needle's pivot at (0, 0): 230 wide, from −142 to 26. */
export function GalvanometerFace({ divisions, small }: { divisions: number; /** In the scene: no numbers, a bolder needle. */ small?: boolean }) {
  const a = at(-DIVISIONS, 112);
  const b = at(DIVISIONS, 112);
  return (
    <g data-small={small || undefined}>
      <rect x="-122" y="-150" width="244" height="180" rx="16" className="lab-meter__case" />
      <rect x="-108" y="-138" width="216" height="142" rx="8" className="lab-meter__dial" />
      <path d={`M${a.x} ${a.y} A112 112 0 0 1 ${b.x} ${b.y}`} className="lab-meter__arc" />
      {Array.from({ length: DIVISIONS * 2 + 1 }, (_, i) => i - DIVISIONS)
        .filter((d) => !small || d % 10 === 0)
        .map((d) => {
          const long = d % 10 === 0;
          const p = at(d, 112);
          const q = at(d, long ? 98 : d % 5 === 0 ? 102 : 106);
          return <line key={d} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={long ? "lab-meter__major" : "lab-meter__minor"} />;
        })}
      {!small &&
        [-30, -20, -10, 0, 10, 20, 30].map((d) => {
          const p = at(d, 122);
          return <text key={d} x={p.x} y={p.y + 3} textAnchor="middle" className="lab-meter__label brg-num">{Math.abs(d)}</text>;
        })}
      <text x="0" y="-34" textAnchor="middle" className="lab-meter__symbol">G</text>
      <g className="brg-needle" style={{ transform: `rotate(${divisions * PER_DIVISION}deg)` }}>
        <line x1="0" y1="8" x2="0" y2="-108" />
      </g>
      <path d="M-122 4 H122 V14 A16 16 0 0 1 106 30 H-106 A16 16 0 0 1 -122 14 Z" className="lab-meter__case" />
      <circle cx="0" cy="4" r="9" className="lab-meter__hub" />
      <circle cx="0" cy="4" r="3.4" className="brg-screw" />
    </g>
  );
}
