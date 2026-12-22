import { axisCrossings, meetings, turningPoints, type Feature } from "@/lib/domain/board/graphs/features";
import { visibleBox } from "@/lib/domain/board/view";
import type { BoardStore } from "./board";
import { fnOf } from "./paint-graphs";

export type CurveFeature = Feature & { curve: string };

/**
 * The marked points of every curve, looked for a little beyond the window and kept until the window has moved past
 * them, so dragging a graph does not search again on every frame.
 */
export function featureFinder(board: BoardStore): () => readonly CurveFeature[] {
  let kept: { key: string; x0: number; x1: number; found: CurveFeature[] } | null = null;
  return () => {
    const { doc, view, size } = board.state;
    const marks = doc.marks;
    if (!marks || doc.curves.length === 0 || size.w === 0) return [];
    const box = visibleBox(view, size);
    const [a, b] = [box.minX * doc.axes.x, box.maxX * doc.axes.x];
    const readings = board.curves;
    const key = JSON.stringify([marks, doc.axes, doc.degrees, doc.curves.map((c) => [c.id, c.latex, c.hidden, c.latex in readings])]);
    const wide = kept ? kept.x1 - kept.x0 : 0;
    if (kept && kept.key === key && a >= kept.x0 && b <= kept.x1 && wide < (b - a) * 4) return kept.found;

    const x0 = a - (b - a) * 0.5;
    const x1 = b + (b - a) * 0.5;
    const found: CurveFeature[] = [];
    const fns = doc.curves.flatMap((c) => {
      const read = readings[c.latex];
      const fn = read && !c.hidden ? fnOf(read, Boolean(doc.degrees)) : null;
      return fn ? [{ id: c.id, fn }] : [];
    });
    for (const [i, { id, fn }] of fns.entries()) {
      if (marks.axes) found.push(...axisCrossings(fn, x0, x1).map((f) => ({ ...f, curve: id })));
      if (marks.turns) found.push(...turningPoints(fn, x0, x1).map((f) => ({ ...f, curve: id })));
      if (marks.meets) for (const other of fns.slice(i + 1)) found.push(...meetings(fn, other.fn, x0, x1).map((f) => ({ ...f, curve: id })));
    }
    kept = { key, x0, x1, found: found.slice(0, 60) };
    return kept.found;
  };
}
