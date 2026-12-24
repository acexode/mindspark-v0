import { drawGraph } from "@/lib/domain/board/graphs/region";
import { toScreen } from "@/lib/domain/board/view";
import { graphWindow, shownGraphs } from "./graphs";
import { inkOf } from "./palette";
import { toPixelSpace, type Ctx, type Scene } from "./scene";

/** The slope of each inequality's own pencil lines, so that two lots crossing can still be told apart. */
const SLOPES = [Math.PI / 4, -Math.PI / 4, Math.PI / 12, -Math.PI / 2.4];
const GAP = 11;

/**
 * Inequalities, under the axes and curves. Either the part of the paper that makes all of them true is tinted, or, as many
 * exam papers ask, each one's unwanted side is ruled over with pencil lines and the answer is what is left clear.
 */
export function paintRegions(ctx: Ctx, scene: Scene) {
  const shaded = shownGraphs(scene).filter(({ graph }) => graph.op);
  if (!shaded.length) return;
  const { doc, view, size, palette, ratio } = scene;
  const window = graphWindow(scene);
  const outline = (areas: number[][]) => {
    ctx.beginPath();
    for (const area of areas) {
      for (let i = 0; i < area.length; i += 2) {
        const p = toScreen(view, size, { x: area[i]! / doc.axes.x, y: area[i + 1]! / doc.axes.y });
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
    }
  };
  toPixelSpace(ctx, ratio);

  if (doc.shade === "unwanted") {
    shaded.forEach(({ curve, graph }, n) => {
      ctx.save();
      outline(drawGraph(graph, window, size.w, size.h).areas);
      ctx.rect(0, 0, size.w, size.h);
      ctx.clip("evenodd");
      ctx.strokeStyle = inkOf(palette, curve.ink);
      ctx.globalAlpha = Number(palette.hatch);
      hatch(ctx, scene, SLOPES[n % SLOPES.length]!);
      ctx.restore();
    });
    return;
  }
  ctx.save();
  for (const { graph } of shaded) {
    outline(drawGraph(graph, window, size.w, size.h).areas);
    ctx.clip("evenodd");
  }
  // One takes the colour of its own line; what several share belongs to none of them.
  ctx.fillStyle = shaded.length === 1 ? inkOf(palette, shaded[0]!.curve.ink) : palette.region;
  ctx.globalAlpha = Number(palette.wash) * (shaded.length === 1 ? 1 : 1.5);
  ctx.fillRect(0, 0, size.w, size.h);
  ctx.restore();
}

/** Ruled lines that stay on the paper as it moves. */
function hatch(ctx: Ctx, { view, size }: Scene, slope: number) {
  const o = toScreen(view, size, { x: 0, y: 0 });
  const reach = Math.hypot(size.w, size.h) / 2 + GAP;
  const [cx, cy] = [size.w / 2, size.h / 2];
  const [dx, dy] = [Math.cos(slope), -Math.sin(slope)];
  // How far the middle of the window is from the line through the origin, counted in gaps.
  const off = (cx - o.x) * -dy + (cy - o.y) * dx;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let d = Math.ceil((off - reach) / GAP) * GAP; d <= off + reach; d += GAP) {
    const [mx, my] = [cx - dy * (d - off), cy + dx * (d - off)];
    ctx.moveTo(mx - dx * reach, my - dy * reach);
    ctx.lineTo(mx + dx * reach, my + dy * reach);
  }
  ctx.stroke();
}
