import { boxOfAll } from "./edit";
import { evaluate } from "./geometry/evaluate";
import { thin } from "./stroke";
import type { BoardDoc } from "./types";
import { union, type Box } from "./view";

/** Points a small picture of a board may carry: enough to recognise it, little enough to send forty at once. */
const POINTS = 900;

/** What the drawing covers: hand-drawn items, points, whole circles. Graphs are shown round the origin. */
export function boxOfDoc(doc: BoardDoc): Box | null {
  const shapes = [...evaluate(doc.geo).values()].map((s): Box | null => {
    if (!s || s.k === "line") return null;
    const r = s.k === "circle" ? s.r : 0;
    return { minX: s.x - r, maxX: s.x + r, minY: s.y - r, maxY: s.y + r };
  });
  return union([boxOfAll(doc.items), ...shapes, doc.curves.length ? { minX: -6, maxX: 6, minY: -4.5, maxY: 4.5 } : null]);
}

/** The same drawing with its strokes thinned to what shows at thumbnail size. */
export function miniature(doc: BoardDoc): BoardDoc {
  const box = boxOfDoc(doc);
  if (!box) return doc;
  const tolerance = Math.max(box.maxX - box.minX, box.maxY - box.minY) / 260;
  let left = POINTS;
  const items = doc.items.flatMap((item) => {
    if (item.k !== "pen" && item.k !== "marker") return left > 0 ? [item] : [];
    const pts = thin(item.pts, tolerance);
    left -= pts.length / 3;
    return left > 0 ? [{ ...item, pts: pts.map((n) => Math.round(n * 100) / 100) }] : [];
  });
  return { ...doc, items };
}
