import { noise2 } from "../../stage/paint";
import { fade, makeCanvas, mix, teamColour } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

/**
 * Each village's own tree, drawn once at the size it is needed: a flame tree like an open umbrella, a baobab with its
 * great bottle of a trunk, a jacaranda like a cloud, a moringa all feathers. Light comes from the west (the left).
 */

export interface Sprite {
  canvas: HTMLCanvasElement;
  /** The same shape in shadow, for laying on the ground. */
  shade: HTMLCanvasElement;
  /** Size in units of tree height, and where its foot is. */
  w: number;
  h: number;
  fx: number;
  fy: number;
}
export const KINDS = 3;
const TALL = 100;
const BOX = { w: 132, h: 120, fx: 66, fy: 112 };

interface Leaf {
  dark: string;
  mid: string;
  light: string;
  spark: string;
}
type Blob = [x: number, y: number, r: number];

/** A crown: every blob in shadow first, then the middle tone, then the side the sun is on. */
function crown(ctx: Ctx, blobs: Blob[], leaf: Leaf, seed: number, flowers: number, flat = 0.82): void {
  const round = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * flat, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.fillStyle = leaf.dark;
  for (const [x, y, r] of blobs) round(x + r * 0.1, y + r * 0.16, r * 1.04);
  ctx.fillStyle = leaf.mid;
  for (const [x, y, r] of blobs) round(x - r * 0.1, y - r * 0.12, r * 0.86);
  ctx.fillStyle = leaf.light;
  for (const [x, y, r] of blobs) round(x - r * 0.3, y - r * 0.32, r * 0.5);
  for (let i = 0; i < flowers; i++) {
    const [x, y, r] = blobs[i % blobs.length]!;
    const a = noise2(seed + i, 3) * Math.PI * 2;
    const d = Math.sqrt(noise2(seed, i + 7)) * r * 0.92;
    const [fx, fy] = [x + Math.cos(a) * d, y + Math.sin(a) * d * flat];
    ctx.fillStyle = noise2(i, seed) > 0.45 ? leaf.spark : noise2(seed + 2, i) > 0.5 ? leaf.light : leaf.dark;
    ctx.globalAlpha = 0.9;
    round(fx, fy, 1.7 + noise2(i, 9) * 1.5);
  }
  ctx.globalAlpha = 1;
}

function limb(ctx: Ctx, colour: string, from: number, to: number, pts: Array<[number, number]>): void {
  ctx.strokeStyle = colour;
  ctx.lineCap = "round";
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.lineWidth = from + ((to - from) * i) / Math.max(1, pts.length - 2);
    ctx.beginPath();
    ctx.moveTo(...pts[i]!);
    ctx.lineTo(...pts[i + 1]!);
    ctx.stroke();
  }
}

function flame(ctx: Ctx, leaf: Leaf, bark: string, k: number): void {
  const lean = (k - 1) * 5;
  limb(ctx, bark, 8, 6, [[66, 112], [64 + lean, 88], [66 + lean, 74]]);
  for (const x of [-34, -14, 14, 34]) limb(ctx, bark, 4.5, 2.6, [[65 + lean, 84], [66 + lean + x * 0.5, 64], [66 + lean + x, 52]]);
  const c = 66 + lean;
  crown(ctx, [[c - 42, 50, 15], [c + 42, 51, 14], [c - 24, 42, 19], [c + 24, 43, 18], [c, 37, 21], [c - 8, 50, 18], [c + 14, 52, 16]], leaf, 11 + k * 31, 74, 0.62);
}

function baobab(ctx: Ctx, leaf: Leaf, bark: string, light: string, k: number): void {
  const wide = 15 + k * 1.5;
  const c = 66;
  ctx.fillStyle = bark;
  ctx.beginPath();
  ctx.moveTo(c - wide - 6, 113);
  ctx.bezierCurveTo(c - wide - 3, 92, c - wide - 2, 78, c - 8, 58);
  ctx.lineTo(c + 9, 58);
  ctx.bezierCurveTo(c + wide + 3, 78, c + wide + 3, 92, c + wide + 7, 113);
  ctx.quadraticCurveTo(c, 118, c - wide - 6, 113);
  ctx.fill();
  const arms: Blob[] = [[-40, 40, 14], [-23, 25, 15], [0, 17, 16], [24, 24, 15], [41, 40, 13], [-12, 36, 13], [14, 37, 13]];
  arms.slice(0, 5).forEach(([x, y]) => limb(ctx, bark, 9, 4, [[c + x * 0.14, 66], [c + x * 0.55, 50 + Math.abs(x) * 0.05], [c + x, y + 4]]));
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(c - wide - 5, 112);
  ctx.bezierCurveTo(c - wide - 2, 92, c - wide - 1, 78, c - 7, 60);
  ctx.bezierCurveTo(c - 8, 80, c - wide + 4, 94, c - wide + 5, 113);
  ctx.fill();
  crown(ctx, arms.map(([x, y, r]) => [c + x + (k - 1) * 2, y, r * (0.92 + noise2(k, x) * 0.2)] as Blob), leaf, 5 + k * 17, 40, 0.8);
}

function jacaranda(ctx: Ctx, leaf: Leaf, bark: string, k: number): void {
  const lean = (1 - k) * 4;
  limb(ctx, bark, 8, 6, [[66, 112], [67 + lean * 0.4, 92], [66 + lean, 78]]);
  for (const x of [-20, 0, 20]) limb(ctx, bark, 5, 3, [[66 + lean * 0.8, 84], [66 + lean + x * 0.6, 66], [66 + lean + x, 50]]);
  const c = 66 + lean;
  crown(ctx, [[c - 29, 58, 17], [c + 29, 57, 17], [c - 23, 37, 19], [c + 22, 36, 19], [c, 22 + k * 2, 19], [c, 50, 24], [c + 6, 62, 16]], leaf, 23 + k * 13, 78, 0.88);
}

function moringa(ctx: Ctx, leaf: Leaf, bark: string, k: number): void {
  const lean = (k - 1) * 7;
  limb(ctx, bark, 5.5, 4, [[66, 112], [65 + lean * 0.5, 84], [66 + lean, 44]]);
  const top = 66 + lean;
  const sprays: Array<[number, number, number, number]> = [[top, 60, -34, 12], [top, 62, 33, 14], [top, 48, -31, -3], [top, 47, 31, -2], [top, 40, -19, -18], [top, 40, 20, -17], [top, 38, 1, -25]];
  for (const pass of [0, 1, 2]) {
    ctx.fillStyle = [leaf.dark, leaf.mid, leaf.light][pass]!;
    for (const [x, y, dx, dy] of sprays) {
      if (pass === 0) limb(ctx, bark, 2.4, 1.6, [[x, y], [x + dx * 0.55, y + dy * 0.8 - 3], [x + dx, y + dy + 4]]);
      ctx.fillStyle = [leaf.dark, leaf.mid, leaf.light][pass]!;
      // Leaflets hanging either side of each stalk, smaller towards the tip.
      for (let i = 1; i <= 7; i++) {
        const t = i / 7;
        const [px, py] = [x + dx * t * 1.12, y + dy * t - 4 * Math.sin(t * Math.PI) + t * t * 7];
        const r = 7.4 - t * 2.6;
        ctx.beginPath();
        ctx.ellipse(px - pass * 1.5, py + 3 - pass * 2.6, r * (1 - pass * 0.24), r * 0.74 * (1 - pass * 0.22), dx > 0 ? 0.5 : -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.fillStyle = leaf.spark;
  for (let i = 0; i < 26; i++) {
    const [x, y, dx, dy] = sprays[i % sprays.length]!;
    const t = 0.35 + noise2(i, k) * 0.7;
    ctx.beginPath();
    ctx.arc(x + dx * t + (noise2(k, i) - 0.5) * 8, y + dy * t + (noise2(i, 5) - 0.5) * 9, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Three of each village's tree, `tall` pixels high. */
export function growTrees(pal: Palette, tall: number, scale: number): Sprite[][] {
  const bark = mix(pal.soil!, pal.shade!, 0.3);
  const t = (i: number) => teamColour(pal, i);
  const leaves: Leaf[] = [
    { dark: mix(pal.flame!, pal.leaf1!, 0.42), mid: mix(t(0), pal.flame!, 0.4), light: t(0), spark: mix(t(0), pal.dust!, 0.45) },
    { dark: mix(t(1), pal.leaf1!, 0.72), mid: mix(t(1), pal.leaf1!, 0.24), light: mix(t(1), pal.dust!, 0.22), spark: mix(t(1), pal.dust!, 0.72) },
    { dark: mix(pal.jacaranda!, pal.shade!, 0.24), mid: mix(t(2), pal.jacaranda!, 0.4), light: mix(t(2), pal.dust!, 0.18), spark: mix(t(2), pal.dust!, 0.62) },
    { dark: mix(t(3), pal.leaf1!, 0.78), mid: mix(t(3), pal.leaf2!, 0.36), light: mix(t(3), pal.dust!, 0.2), spark: pal.moringa! },
  ];
  return leaves.map((leaf, team) =>
    Array.from({ length: KINDS }, (_, k) => {
      const zoom = (tall * scale) / TALL;
      const { canvas, ctx } = makeCanvas(BOX.w, BOX.h, zoom);
      if (team === 0) flame(ctx, leaf, bark, k);
      else if (team === 1) baobab(ctx, leaf, mix(pal.baobab!, pal.soil!, 0.35), mix(pal.baobab!, pal.dust!, 0.4), k);
      else if (team === 2) jacaranda(ctx, leaf, bark, k);
      else moringa(ctx, leaf, mix(pal.baobab!, pal.soil!, 0.45), k);
      return { canvas, shade: silhouette(canvas, pal.shade!), w: BOX.w / TALL, h: BOX.h / TALL, fx: BOX.fx / TALL, fy: BOX.fy / TALL };
    }),
  );
}

/** Kept very small and stretched back out, which is all it takes to make a shadow soft. */
export function silhouette(of: HTMLCanvasElement, colour: string): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(22, (22 * of.height) / of.width);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(of, 0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = fade(colour, 0.36);
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Stands something up with its foot at x, y. `grow` squashes it as it springs up; `lean` tips it over. */
export function stand(ctx: Ctx, s: Sprite, x: number, y: number, tall: number, grow = 1, lean = 0): void {
  ctx.save();
  ctx.translate(x, y);
  if (lean) ctx.transform(1, 0, lean, 1, 0, 0);
  const wide = tall * (0.5 + grow * 0.5) * Math.min(1, grow * 3);
  ctx.drawImage(s.canvas, -s.fx * wide, -s.fy * tall * grow, s.w * wide, s.h * tall * grow);
  ctx.restore();
}

/** Its shadow, falling away from the sun: long, to the east and a little towards us. */
export function castShade(ctx: Ctx, s: Sprite, x: number, y: number, tall: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(0.95, 0.1, -0.92, -0.22, 0, 0);
  ctx.drawImage(s.shade, -s.fx * tall, -s.fy * tall, s.w * tall, s.h * tall);
  ctx.restore();
}
