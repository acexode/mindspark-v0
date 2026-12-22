import { clamp, makeCanvas, mix, noise2 } from "../../stage/paint";
import type { Palette } from "../../stage/types";
import { wander } from "./relief";

const SIZE = 150;

/**
 * One billow of the sandstorm: many balls of dust melted into each other and lit from above on the left, like the
 * head of a thundercloud made of earth. Shaded a pixel at a time, once.
 */
export function billow(pal: Palette, k: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(SIZE, SIZE);
  const image = ctx.createImageData(SIZE, SIZE);
  const stops = [mix(pal.shade!, pal.sand4!, 0.65), pal.sand4!, pal.sand3!, mix(pal.sand3!, pal.sand2!, 0.7), pal.sand2!, pal.sand1!, pal.dust!];
  const tones = Array.from({ length: 256 }, (_, i) => {
    const at = (i / 255) * (stops.length - 1);
    const j = Math.min(stops.length - 2, Math.floor(at));
    return parseInt(mix(stops[j]!, stops[j + 1]!, at - j).slice(1), 16);
  });
  const balls = Array.from({ length: 24 }, (_, i) => {
    const a = i * 2.4 + k * 1.9;
    const out = Math.sqrt(i / 24) * 44;
    return { x: SIZE / 2 + Math.cos(a) * out, y: SIZE / 2 + 4 + Math.sin(a) * out, r: 25 - Math.sqrt(i) * 2.4 + noise2(i, k) * 9, z: 20 - out * 0.42 };
  });
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const wx = x + (wander(x * 0.09 + k * 9, y * 0.09) - 0.5) * 13;
      const wy = y + (wander(x * 0.09, y * 0.09 + k * 9) - 0.5) * 13;
      let sum = 0;
      let nx = 0;
      let ny = 0;
      let top = 0;
      for (const b of balls) {
        const dx = wx - b.x;
        const dy = wy - b.y;
        const left = b.r * b.r - dx * dx - dy * dy;
        if (left <= 0) continue;
        const up = Math.sqrt(left);
        // The nearest ball counts for most, but not for all, so there are folds and no hard seams.
        const w = Math.exp((up + b.z) * 0.17) * Math.min(1, up / 6);
        sum += w;
        nx += (w * dx) / b.r;
        ny += (w * dy) / b.r;
        top += w * up;
      }
      if (sum === 0) continue;
      const light = 0.5 - (nx / sum) * 0.3 - (ny / sum) * 0.5 - ((y / SIZE) - 0.5) * 0.42 + (wander(x * 0.25, y * 0.25 + k * 5) - 0.5) * 0.12;
      const c = tones[Math.round(clamp(light) * 255)]!;
      const at = (y * SIZE + x) * 4;
      image.data[at] = c >> 16;
      image.data[at + 1] = (c >> 8) & 255;
      image.data[at + 2] = c & 255;
      image.data[at + 3] = Math.round(clamp(top / sum / 13) * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
