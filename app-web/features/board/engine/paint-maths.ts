import type { TextItem } from "@/lib/domain/board/types";
import { toPixelSpace, type Ctx, type Scene } from "./scene";
import { inkOf } from "./palette";
import { toScreen } from "@/lib/domain/board/view";
import { mathsProbe } from "./measure";

/**
 * Maths labels for a saved picture. The page has already laid the maths out with the right fonts, so its letters,
 * bars and root signs are copied one by one from where they are; no picture of a page, no extra library.
 */
export function paintMaths(ctx: Ctx, scene: Scene) {
  for (const item of scene.doc.items) if (item.k === "maths") paintOne(ctx, scene, item);
}

function paintOne(ctx: Ctx, scene: Scene, item: TextItem) {
  const px = item.size * scene.view.scale;
  const probe = mathsProbe(item.text, px);
  const origin = probe.getBoundingClientRect();
  const at = toScreen(scene.view, scene.size, item.at);
  const colour = inkOf(scene.palette, item.ink);
  toPixelSpace(ctx, scene.ratio);
  ctx.save();
  ctx.translate(at.x - origin.left, at.y - origin.top);
  ctx.fillStyle = colour;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  const walker = document.createTreeWalker(probe, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? "";
    if (!text.trim() || text === "\u200b") continue;
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    const style = getComputedStyle(node.parentElement!);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const m = ctx.measureText(text);
    // The text's box is its font's ascent and descent; the letters stand on the line between them.
    const share = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
    ctx.fillText(text, box.left, box.top + box.height * share);
  }
  for (const bar of probe.querySelectorAll<HTMLElement>(".frac-line, .overline-line, .underline-line")) {
    const box = bar.getBoundingClientRect();
    const thick = Math.max(1, parseFloat(getComputedStyle(bar).borderBottomWidth) || px * 0.04);
    ctx.fillRect(box.left, box.bottom - thick, box.width, thick);
  }
  for (const svg of probe.querySelectorAll("svg")) {
    const box = svg.getBoundingClientRect();
    const [vx, vy, , vh] = (svg.getAttribute("viewBox") ?? "0 0 1 1").split(/\s+/).map(Number) as [number, number, number, number];
    const scale = box.height / vh;
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.left, box.top, box.width, box.height);
    ctx.clip();
    ctx.translate(box.left, box.top);
    ctx.scale(scale, scale);
    ctx.translate(-vx, -vy);
    for (const path of svg.querySelectorAll("path")) ctx.fill(new Path2D(path.getAttribute("d") ?? ""));
    ctx.restore();
  }
  ctx.restore();
  probe.remove();
}
