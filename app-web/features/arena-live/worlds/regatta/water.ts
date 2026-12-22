import { clamp, fade, mix, noise2 } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

/** Sky, sun and river. `dusk` runs from 0 (the start) to 1 (the sun is gone). */
export interface Light {
  dusk: number;
  sky: [string, string, string, string];
  sunX: number;
  sunY: number;
  sunR: number;
  horizon: number;
}

export function lightAt(pal: Palette, dusk: number, w: number, horizon: number, tall: number): Light {
  const k = clamp(dusk) ** 1.4;
  const sunR = tall * 0.105;
  return {
    dusk: clamp(dusk),
    sky: [mix(pal.day1!, pal.dusk1!, k), mix(pal.day2!, pal.dusk2!, k), mix(pal.day3!, pal.dusk3!, k), mix(pal.day4!, pal.dusk4!, k)],
    sunX: w * 0.7,
    sunY: horizon - tall * 0.27 * (1 - clamp(dusk)) + sunR * 1.05 * clamp(dusk) ** 3,
    sunR,
    horizon,
  };
}

export function drawSky(ctx: Ctx, l: Light, w: number, t: number, pal: Palette): void {
  const sky = ctx.createLinearGradient(0, 0, 0, l.horizon);
  l.sky.forEach((c, i) => sky.addColorStop([0, 0.42, 0.78, 1][i]!, c));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, l.horizon + 1);
  if (l.dusk > 0.6) {
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = fade(pal.sun!, (l.dusk - 0.6) * 1.9 * (0.3 + noise2(i, 3) * 0.6) * (0.75 + Math.sin(t * 2 + i) * 0.25));
      ctx.fillRect(noise2(i, 1) * w, noise2(i, 2) ** 1.5 * l.horizon * 0.6, 1.6, 1.6);
    }
  }
  const g = ctx.createRadialGradient(l.sunX, l.sunY, l.sunR * 0.6, l.sunX, l.sunY, l.sunR * 8);
  g.addColorStop(0, fade(pal.sun!, 0.75));
  g.addColorStop(0.18, fade(pal.sunHalo!, 0.42));
  g.addColorStop(0.5, fade(pal.sunHalo!, 0.12));
  g.addColorStop(1, fade(pal.sunHalo!, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, l.horizon + 1);
  // Long thin clouds, lit from underneath.
  for (let i = 0; i < 9; i++) {
    const y = l.horizon * (0.16 + noise2(i, 9) * 0.66);
    const x = ((noise2(i, 5) * 1.4 + t * 0.0016 * (1 + noise2(i, 6))) % 1.4) * w - w * 0.2;
    const len = w * (0.1 + noise2(i, 7) * 0.2);
    const near = 1 - Math.min(1, Math.abs(y - l.sunY) / l.horizon);
    ctx.fillStyle = fade(mix(l.sky[1], pal.sun!, near * 0.55), 0.34);
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(x + len * (k * 0.3), y + k * 3 - 3, len * (0.55 - k * 0.1), 2.6 + noise2(i, k) * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, l.horizon);
  ctx.clip();
  const disc = ctx.createLinearGradient(0, l.sunY - l.sunR, 0, l.sunY + l.sunR);
  disc.addColorStop(0, pal.sun!);
  disc.addColorStop(1, mix(pal.sunHalo!, pal.dusk3!, l.dusk * 0.5));
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(l.sunX, l.sunY, l.sunR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** The river from the horizon to the bottom of the screen, with the sun lying across it. `slide` is how far we have come. */
export function drawWater(ctx: Ctx, l: Light, w: number, h: number, t: number, slide: number, pal: Palette): void {
  const deep = h - l.horizon;
  const water = ctx.createLinearGradient(0, l.horizon, 0, h);
  water.addColorStop(0, mix(l.sky[3], pal.water1!, 0.35));
  water.addColorStop(0.22, mix(pal.water1!, pal.water2!, 0.45 + l.dusk * 0.35));
  water.addColorStop(0.6, mix(pal.water2!, pal.water3!, 0.35 + l.dusk * 0.4));
  water.addColorStop(1, pal.water3!);
  ctx.fillStyle = water;
  ctx.fillRect(0, l.horizon, w, deep);

  ctx.lineCap = "round";
  const rows = 34;
  for (let i = 0; i < rows; i++) {
    const k = ((i + 0.5) / rows) ** 1.7;
    const y = l.horizon + 3 + k * deep;
    const near = 0.25 + k * 1.6;
    // The sun's road, broken into strokes that never sit still.
    const wide = l.sunR * (0.9 + k * 3.2);
    for (let j = 0; j < 4; j++) {
      const n = noise2(i, j * 7 + Math.floor(t * 2.2 + noise2(i, j) * 3));
      const x = l.sunX + (n - 0.5) * 2 * wide;
      const len = (7 + n * 26) * near;
      ctx.strokeStyle = fade(pal.sun!, (0.62 - k * 0.42) * (1 - l.dusk * 0.75) * (0.5 + n * 0.5));
      ctx.lineWidth = 1 + near * 1.3;
      ctx.beginPath();
      ctx.moveTo(x - len, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
    for (let j = 0; j < 6; j++) {
      const n = noise2(i * 3 + 1, j);
      const x = (((n * w * 1.3 - slide * near * 0.75) % (w * 1.3)) + w * 1.3) % (w * 1.3) - w * 0.15;
      const len = (14 + n * 34) * near;
      const y2 = y + Math.sin(t * 1.3 + n * 20) * 1.6 * near;
      ctx.strokeStyle = fade(j % 2 ? l.sky[2] : pal.water3!, 0.16 + n * 0.12);
      ctx.lineWidth = 0.8 + near * 0.9;
      ctx.beginPath();
      ctx.moveTo(x - len, y2);
      ctx.quadraticCurveTo(x, y2 - 2.6 * near, x + len, y2);
      ctx.stroke();
    }
  }
}
