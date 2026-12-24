import { paintGeometry } from "./paint-geometry";
import { paintCurves } from "./paint-graphs";
import { paintRegions } from "./paint-regions";
import { paintItems } from "./paint-items";
import { paintAxes, paintPaper } from "./paint-paper";
import type { Ctx, Scene } from "./scene";

/** The whole picture, from the paper up. */
export function paintScene(ctx: Ctx, scene: Scene) {
  paintPaper(ctx, scene);
  paintRegions(ctx, scene);
  paintAxes(ctx, scene);
  paintCurves(ctx, scene);
  paintGeometry(ctx, scene);
  paintItems(ctx, scene);
}
