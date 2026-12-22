import type { Construction } from "@/lib/content/construction-schema";
import { checkConstruction } from "@/lib/domain/board/geometry/check";
import { evaluate, parentsOf } from "@/lib/domain/board/geometry/evaluate";
import { isPointKind, type Shape } from "@/lib/domain/board/geometry/types";

const W = 200;
const H = 128;
const PAD = 20;

/** What to make, not how: the starting drawing in ink and the finished line or circle in colour, with no arcs shown. */
export function ConstructionFigure({ task }: { task: Construction }) {
  const shapes = evaluate(task.solution);
  const found = new Set(checkConstruction(task.solution, task.goal).targets.map((t) => t.id));
  // The points a found segment ends on (corner C of a triangle) are part of what is made.
  const ends = new Set(task.solution.filter((o) => found.has(o.id) && o.k === "segment").flatMap(parentsOf));
  const shown = task.solution.filter((o) => o.given || found.has(o.id) || ends.has(o.id));

  const xs: number[] = [];
  const ys: number[] = [];
  for (const o of shown) {
    const s = shapes.get(o.id);
    if (s?.k === "point") {
      xs.push(s.x);
      ys.push(s.y);
    } else if (s?.k === "circle") {
      xs.push(s.x - s.r, s.x + s.r);
      ys.push(s.y - s.r, s.y + s.r);
    }
  }
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const tall = Math.max(...ys) - Math.min(...ys);
  const flat = tall < 2;
  const cx = mid(xs);
  const cy = mid(ys) + (flat && !task.start.some((o) => o.k === "segment" && o.id === "AB" && task.order === 1) ? 1.8 : 0);
  const scale = Math.min((W - PAD * 2) / (Math.max(...xs) - Math.min(...xs)), (H - PAD * 2) / Math.max(tall, 3.6));
  const px = (x: number) => W / 2 + (x - cx) * scale;
  const py = (y: number) => H / 2 - (y - cy) * scale;

  const draw = (s: Shape) => {
    if (s.k === "circle") return <circle cx={px(s.x)} cy={py(s.y)} r={s.r * scale} />;
    if (s.k !== "line") return null;
    const reach = 40;
    const at = (t: number) => ({ x: px(s.x + s.dx * t), y: py(s.y + s.dy * t) });
    const a = at(Math.max(s.min, -reach));
    const b = at(Math.min(s.max, reach));
    return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
  };

  return (
    <svg className="bd-figure" viewBox={`0 0 ${W} ${H}`} aria-hidden focusable="false">
      <g className="bd-figure__given">{shown.filter((o) => o.given && !isPointKind(o)).map((o) => <g key={o.id}>{draw(shapes.get(o.id)!)}</g>)}</g>
      <g className="bd-figure__made">{shown.filter((o) => !o.given && !isPointKind(o)).map((o) => <g key={o.id}>{draw(shapes.get(o.id)!)}</g>)}</g>
      {shown.map((o) => {
        const s = shapes.get(o.id);
        return s?.k === "point" ? <circle key={o.id} className="bd-figure__dot" data-made={!o.given || undefined} cx={px(s.x)} cy={py(s.y)} r="3.2" /> : null;
      })}
    </svg>
  );
}
