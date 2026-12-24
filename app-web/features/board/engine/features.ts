import type { Feature } from "@/lib/domain/board/graphs/features";
import { pointsOfGraphs } from "@/lib/domain/board/graphs/points";
import { visibleBox } from "@/lib/domain/board/view";
import type { BoardStore } from "./board";
import { shownGraphs } from "./graphs";

export type CurveFeature = Feature & { curve: string };

/**
 * The marked points of every curve, looked for a little beyond the window and kept until the window has moved past
 * them, so dragging a graph does not search again on every frame.
 */
export function featureFinder(board: BoardStore): () => readonly CurveFeature[] {
  let kept: { key: string; x0: number; x1: number; y0: number; y1: number; found: CurveFeature[] } | null = null;
  return () => {
    const { doc, view, size } = board.state;
    const marks = doc.marks;
    if (!marks || doc.curves.length === 0 || size.w === 0) return [];
    const box = visibleBox(view, size);
    const [a, b] = [box.minX * doc.axes.x, box.maxX * doc.axes.x];
    const readings = board.curves;
    const key = JSON.stringify([marks, doc.axes, doc.degrees, doc.curves.map((c) => [c.id, c.latex, c.hidden, c.latex in readings])]);
    const wide = kept ? kept.x1 - kept.x0 : 0;
    if (kept && kept.key === key && a >= kept.x0 && b <= kept.x1 && box.minY * doc.axes.y >= kept.y0 && box.maxY * doc.axes.y <= kept.y1 && wide < (b - a) * 4) return kept.found;

    const x0 = a - (b - a) * 0.5;
    const x1 = b + (b - a) * 0.5;
    const y0 = (box.minY - (box.maxY - box.minY) * 0.5) * doc.axes.y;
    const y1 = (box.maxY + (box.maxY - box.minY) * 0.5) * doc.axes.y;
    const shown = shownGraphs({ doc, curves: readings });
    const found = pointsOfGraphs(shown.map((s) => s.graph), { x0, x1, y0, y1 }, marks).map((f): CurveFeature => ({ ...f, curve: shown[f.graph]!.curve.id }));
    kept = { key, x0, x1, y0, y1, found: found.slice(0, 60) };
    return kept.found;
  };
}
