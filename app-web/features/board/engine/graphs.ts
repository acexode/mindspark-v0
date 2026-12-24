import { graphOf, type Fn, type ReadCurve } from "@/lib/domain/board/graphs/curve";
import type { Graph } from "@/lib/domain/board/graphs/relation";
import { visibleBox } from "@/lib/domain/board/view";
import type { Scene } from "./scene";

const built = new WeakMap<ReadCurve, { plain?: Graph | null; degrees?: Graph | null }>();

/** The graph of a reading, made once: what has been followed round a circle is kept with it. */
export function graphFor(curve: ReadCurve, degrees: boolean): Graph | null {
  const made = built.get(curve) ?? {};
  built.set(curve, made);
  const key = degrees ? "degrees" : "plain";
  made[key] ??= graphOf(curve, degrees);
  return made[key] ?? null;
}

/** y as a function of x, for a graph that is one. */
export function fnOf(curve: ReadCurve, degrees: boolean): Fn | null {
  const g = graphFor(curve, degrees);
  return g?.k === "fn" ? g.f : null;
}

/** The graphs on show, with what each came from. */
export function shownGraphs(scene: Pick<Scene, "doc" | "curves">) {
  return scene.doc.curves.flatMap((curve) => {
    const read = scene.curves[curve.latex];
    const graph = read && !curve.hidden ? graphFor(read, Boolean(scene.doc.degrees)) : null;
    return graph ? [{ curve, graph }] : [];
  });
}

/** The window in graph units. */
export function graphWindow({ doc, view, size }: Pick<Scene, "doc" | "view" | "size">) {
  const box = visibleBox(view, size);
  return { x0: box.minX * doc.axes.x, x1: box.maxX * doc.axes.x, y0: box.minY * doc.axes.y, y1: box.maxY * doc.axes.y };
}
