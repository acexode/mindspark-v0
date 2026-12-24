import type { Feature } from "@/lib/domain/board/graphs/features";
import { pointsOfGraphs } from "@/lib/domain/board/graphs/points";
import { visibleBox } from "@/lib/domain/board/view";
import type { BoardStore } from "./board";
import { shownGraphs } from "./graphs";

export type CurveFeature = Feature & { curve: string };

type Finder = () => readonly CurveFeature[];
const finders = new WeakMap<BoardStore, Finder>();
/** How long the paper has to lie still before points are looked for again. */
const STILL = 120;

/** One finder for a board, so the sheet, the list beside it and a saved picture share what was found. */
export function featureFinder(board: BoardStore): Finder {
  const finder = finders.get(board) ?? makeFinder(board);
  finders.set(board, finder);
  return finder;
}

/**
 * The marked points of every curve, looked for a little beyond the window and kept until the window has moved past
 * them. While the paper is moving the ones already found stay up, and the search waits until it stops: on a slow laptop
 * it takes longer than a frame.
 */
function makeFinder(board: BoardStore): Finder {
  let seen = board.state.view;
  let movedAt = 0;
  let waiting: ReturnType<typeof setTimeout> | undefined;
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
    if (view !== seen) {
      seen = view;
      movedAt = performance.now();
    }
    if (kept && kept.key === key && performance.now() - movedAt < STILL) {
      clearTimeout(waiting);
      waiting = setTimeout(() => board.repaint("scene"), STILL + 10);
      return kept.found;
    }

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
