import type { ReadCurve } from "@/lib/domain/board/graphs/curve";
import type { Feature } from "@/lib/domain/board/graphs/features";
import type { GeoObject, Shapes } from "@/lib/domain/board/geometry/types";
import type { BoardDoc } from "@/lib/domain/board/types";
import type { Size, View } from "@/lib/domain/board/view";
import type { Palette } from "./palette";

/** Everything a picture of the board is made from; the screen, a saved image and a thumbnail all paint this. */
export interface Scene {
  doc: BoardDoc;
  view: View;
  size: Size;
  /** Device pixels per CSS pixel. */
  ratio: number;
  palette: Palette;
  shapes: Shapes;
  /** How each curve was read, by its LaTeX. Curves not read yet are not drawn. */
  curves: Readonly<Record<string, ReadCurve>>;
  features: readonly (Feature & { curve: string })[];
  /** Objects from a revealed step, drawn faintly under the student's own. */
  ghost?: readonly GeoObject[];
  ghostShapes?: Shapes;
  /** Objects drawn in the "found it" green. */
  glow?: ReadonlySet<string>;
  /** Objects drawn as picked. */
  picked?: ReadonlySet<string>;
  /** Hand-drawn items left out (being dragged or typed over on the layer above). */
  hidden?: ReadonlySet<string>;
}

export type Ctx = CanvasRenderingContext2D;

/** Paper units with y up. */
export function toPaperSpace(ctx: Ctx, { view, size, ratio }: Pick<Scene, "view" | "size" | "ratio">) {
  const s = view.scale * ratio;
  ctx.setTransform(s, 0, 0, -s, (size.w / 2 - view.cx * view.scale) * ratio, (size.h / 2 + view.cy * view.scale) * ratio);
}
/** CSS pixels with y down. */
export function toPixelSpace(ctx: Ctx, ratio: number) {
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
