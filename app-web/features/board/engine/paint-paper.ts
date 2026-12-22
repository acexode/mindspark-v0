import { multiples, squareStep, tidy } from "@/lib/domain/board/graphs/ticks";
import { toScreen, visibleBox } from "@/lib/domain/board/view";
import { toPixelSpace, type Ctx, type Scene } from "./scene";

/** The sheet: plain, ruled, squared or graph paper. Lines sit on whole pixels so they stay hair-thin and sharp. */
export function paintPaper(ctx: Ctx, scene: Scene) {
  const { doc, size, palette: c, ratio, view } = scene;
  toPixelSpace(ctx, ratio);
  ctx.fillStyle = c.sheet;
  ctx.fillRect(0, 0, size.w, size.h);
  if (doc.paper === "plain") return;
  const box = visibleBox(view, size);
  const crisp = (v: number) => (Math.round(v * ratio) + 0.5) / ratio;
  const upright = (x: number) => crisp(toScreen(view, size, { x, y: 0 }).x);
  const level = (y: number) => crisp(toScreen(view, size, { x: 0, y }).y);
  const rule = (xs: number[], ys: number[], colour: string, width = 1) => {
    ctx.beginPath();
    for (const x of xs) {
      ctx.moveTo(upright(x), 0);
      ctx.lineTo(upright(x), size.h);
    }
    for (const y of ys) {
      ctx.moveTo(0, level(y));
      ctx.lineTo(size.w, level(y));
    }
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.stroke();
  };

  if (doc.paper === "lined") {
    const step = squareStep(view.scale, 22);
    rule([], multiples(box.minY, box.maxY, step), c.rule);
    rule([-8], [], c.margin, 1.5);
    return;
  }
  if (doc.paper === "squared") {
    const step = squareStep(view.scale, 14);
    rule(multiples(box.minX, box.maxX, step), multiples(box.minY, box.maxY, step), c.square);
    rule(multiples(box.minX, box.maxX, step * 5), multiples(box.minY, box.maxY, step * 5), c.square2);
    return;
  }
  // Graph paper: small squares in fifths, as on the exam sheet, until they are too fine to see.
  const step = squareStep(view.scale, 26);
  if ((step / 5) * view.scale >= 5) rule(multiples(box.minX, box.maxX, step / 5), multiples(box.minY, box.maxY, step / 5), c.graph);
  rule(multiples(box.minX, box.maxX, step), multiples(box.minY, box.maxY, step), c.graph2);
}

/** The axes with their numbers. When an axis is off the page, its numbers keep to the edge. */
export function paintAxes(ctx: Ctx, scene: Scene) {
  const { doc, size, palette: c, ratio, view } = scene;
  if (doc.paper !== "graph" && doc.curves.length === 0) return;
  toPixelSpace(ctx, ratio);
  const box = visibleBox(view, size);
  const origin = toScreen(view, size, { x: 0, y: 0 });
  const step = squareStep(view.scale, 46);
  ctx.strokeStyle = ctx.fillStyle = c.axis;
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  if (origin.y > 0 && origin.y < size.h) {
    ctx.moveTo(0, origin.y);
    ctx.lineTo(size.w - 4, origin.y);
  }
  if (origin.x > 0 && origin.x < size.w) {
    ctx.moveTo(origin.x, size.h);
    ctx.lineTo(origin.x, 4);
  }
  ctx.stroke();
  if (origin.y > 0 && origin.y < size.h) tip(ctx, size.w - 3, origin.y, 1, 0);
  if (origin.x > 0 && origin.x < size.w) tip(ctx, origin.x, 3, 0, -1);

  const labelY = Math.min(size.h - 8, Math.max(16, origin.y + 17));
  const labelX = Math.min(size.w - 10, Math.max(30, origin.x - 8));
  ctx.font = `500 12px ${c.ui}`;
  const write = (text: string, x: number, y: number) => {
    // A halo in the paper's colour keeps the numbers clear of the grid and the curves.
    ctx.lineJoin = "round";
    ctx.strokeStyle = c.sheet;
    ctx.lineWidth = 4;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = c.axis;
    ctx.fillText(text, x, y);
  };
  ctx.textAlign = "center";
  const ticks: number[][] = [];
  for (const sx of multiples(box.minX, box.maxX, step)) {
    if (sx === 0) continue;
    const x = toScreen(view, size, { x: sx, y: 0 }).x;
    if (x < 14 || x > size.w - 26) continue;
    ticks.push([x, origin.y - 3, x, origin.y + 3]);
    write(tidy(sx * doc.axes.x, 3), x, labelY);
  }
  ctx.textAlign = "right";
  for (const sy of multiples(box.minY, box.maxY, step)) {
    if (sy === 0) continue;
    const y = toScreen(view, size, { x: 0, y: sy }).y;
    if (y < 24 || y > size.h - 14) continue;
    ticks.push([origin.x - 3, y, origin.x + 3, y]);
    write(tidy(sy * doc.axes.y, 3), labelX, y + 4);
  }
  if (origin.x > 10 && origin.x < size.w && origin.y > 0 && origin.y < size.h - 10) write("0", origin.x - 7, origin.y + 17);
  ctx.beginPath();
  for (const [a, b, d, e] of ticks) {
    ctx.moveTo(a!, b!);
    ctx.lineTo(d!, e!);
  }
  ctx.strokeStyle = c.axis;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.font = `italic 17px ${c.maths}`;
  ctx.textAlign = "center";
  if (origin.y > 24 && origin.y < size.h) write("x", size.w - 12, origin.y - 9);
  if (origin.x > 0 && origin.x < size.w - 20) write("y", origin.x + 14, 14);
}

function tip(ctx: Ctx, x: number, y: number, dx: number, dy: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - dx * 9 - dy * 4.5, y - dy * 9 - dx * 4.5);
  ctx.lineTo(x - dx * 9 + dy * 4.5, y - dy * 9 + dx * 4.5);
  ctx.closePath();
  ctx.fill();
}
