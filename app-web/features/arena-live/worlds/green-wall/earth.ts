import { clamp, makeCanvas, mix } from "../../stage/paint";
import type { Palette } from "../../stage/types";
import { RISE, type Camera } from "./camera";
import { ROCK, wander, WATER, type Relief } from "./relief";

/**
 * Paints the ground a column at a time, near to far, so dunes really do hide what is behind them, and carries the
 * sun's shadow across from the west. It is made twice in one pass: bare, and with grass over the land. Whatever is
 * planted is then cut out of the second and laid on the first.
 */

/** How steeply the sun comes down: lower is later in the day, with longer shadows. */
const SUN = 0.62;

/** 256 steps from dark to light, ready to write straight into an image. */
function ramp(stops: string[]): Uint32Array {
  return Uint32Array.from({ length: 256 }, (_, i) => {
    const k = (i / 255) * (stops.length - 1);
    const at = Math.min(stops.length - 2, Math.floor(k));
    const n = parseInt(mix(stops[at]!, stops[at + 1]!, k - at).slice(1), 16);
    return 0xff000000 | ((n & 255) << 16) | (n & 0xff00) | (n >> 16);
  });
}

export interface Earth {
  bare: HTMLCanvasElement;
  green: HTMLCanvasElement;
}

/** Learnt from the last picture: a slow laptop gets a slightly softer desert rather than a long wait. */
let fineness = 0.9;

export function paintEarth(w: number, h: number, cam: Camera, relief: Relief, pal: Palette): Earth {
  const began = performance.now();
  const scale = fineness;
  const bare = makeCanvas(w, h, scale);
  const green = makeCanvas(w, h, scale);
  const [pw, ph] = [bare.canvas.width, bare.canvas.height];
  const [a, b] = [bare.ctx.createImageData(pw, ph), green.ctx.createImageData(pw, ph)];
  const [outA, outB] = [new Uint32Array(a.data.buffer), new Uint32Array(b.data.buffer)];

  const sand = ramp([pal.shade!, pal.sand4!, pal.sand3!, pal.sand2!, pal.sand1!, pal.sky!, pal.dust!]);
  const grass = ramp([mix(pal.leaf1!, pal.shade!, 0.55), mix(pal.leaf1!, pal.shade!, 0.2), pal.leaf1!, pal.leaf2!, pal.leaf2!, pal.leaf3!, mix(pal.leaf3!, pal.dust!, 0.4)]);
  const stone = ramp([mix(pal.shade!, pal.stone!, 0.2), mix(pal.shade!, pal.stone!, 0.55), pal.stone!, mix(pal.stone!, pal.dust!, 0.45), pal.dust!]);
  const water = ramp([pal.dust!, mix(pal.water!, pal.dust!, 0.5), pal.water!, mix(pal.water!, pal.deep!, 0.6), pal.deep!]);
  const cliff = ramp([pal.shade!, pal.sand4!, pal.sand3!, pal.sand2!]);
  const haze = parseInt(pal.sky!.slice(1), 16);
  const [hr, hg, hb] = [haze >> 16, (haze >> 8) & 255, haze & 255];
  const veil = (c: number, k: number) => {
    const part = (v: number, to: number) => Math.round(v + (to - v) * k);
    return 0xff000000 | (part((c >> 16) & 255, hb) << 16) | (part((c >> 8) & 255, hg) << 8) | part(c & 255, hr);
  };

  // One row of samples per pixel of flat ground, from well below the picture up to the horizon.
  const first = ph + Math.round(cam.unit * 2.4 * scale);
  const last = Math.max(0, Math.ceil(cam.horizon * scale) + 1);
  // Past the land each pixel covers a lot of ground, so it is looked at five times.
  const turn = Math.max(last, Math.floor(cam.down(cam.far) * scale));
  const rows = [...Array.from({ length: first - turn }, (_, i) => first - i), ...Array.from({ length: (turn - last) * 5 }, (_, i) => turn - i / 5)];
  const n = rows.length;
  const ys = Float32Array.from(rows, (row) => cam.depthAt(row / scale));
  const ss = ys.map((y) => cam.scale(y));
  const mist = ys.map((y) => (y < cam.far ? clamp((cam.far - y) * 0.022, 0, 0.72) : 0));
  // The last of the desert lies flat, or its dunes would be thinner than a pixel.
  const calm = ys.map((_, i) => clamp((rows[i]! / scale - cam.horizon) / Math.max(20, cam.down(cam.far) - cam.horizon) - 0.12) ** 0.7);
  const before = new Float32Array(n);
  const landed = new Uint8Array(n);
  const shade = new Float32Array(n).fill(-9);

  // The colour of the ground where the relief was last looked at: bare, and planted.
  let bareTone = 0;
  let greenTone = 0;
  const tone = (x: number, y: number, fine: number, lit: number, dark: number) => {
    const { what } = relief;
    if (what === WATER) {
      bareTone = greenTone = water[Math.round(clamp(0.16 + relief.deep * 1.15 - (relief.deep < 0.1 ? 0.2 : 0) + dark * 0.1) * 255)]!;
    } else if (what === ROCK) {
      const grain = (wander(x * 7, y * 3) - 0.5) * 0.22 + (wander(x * 14, y * 1.5) - 0.5) * 0.12;
      bareTone = greenTone = stone[Math.round(clamp((lit * 0.86 + grain) * (1 - dark * 0.5)) * 255)]!;
    } else {
      const ripple = fine === 0 ? 0 : Math.sin((x * 2.3 + wander(x * 0.8, y * 0.9) * 2.4 + y * 0.25) * 10) * 0.05 * fine * wander(x * 0.5 + 60, y * 0.5);
      bareTone = greenTone = sand[Math.round(clamp((lit + ripple + (wander(x * 9, y * 9) - 0.5) * 0.05) * (1 - dark * 0.44)) * 255)]!;
      if (!relief.onLand) return;
      const tuft = (wander(x * 24, y * 13) - 0.5) * 0.2 * fine + (wander(x * 7, y * 7) - 0.5) * 0.12 + (wander(x * 1.6, y * 1.6) - 0.5) * 0.2;
      greenTone = grass[Math.round(clamp((lit * 0.92 + tuft) * (1 - dark * 0.42)) * 255)]!;
    }
  };

  for (let px = 0; px < pw; px++) {
    let top = ph;
    let was = 0;
    let land = false;
    for (let i = 0; i < n; i++) {
      const y = ys[i]!;
      const s = ss[i]!;
      const x = cam.across(px / scale, s);
      const high = relief.height(x, y) * calm[i]!;
      const onLand = relief.onLand;
      const step = 1 / (s * scale);
      const east = px === 0 || onLand !== (landed[i] === 1) ? 0 : (high - before[i]!) / step;
      landed[i] = onLand ? 1 : 0;
      const north = i === 0 ? 0 : (high - was) / Math.max(1e-3, ys[i - 1]! - y);
      before[i] = high;
      const cast = Math.max(high, shade[i]! - step * SUN);
      shade[i] = cast;
      const sy = Math.round(rows[i]! - high * s * RISE * scale);
      if (sy < top && sy < ph) {
        const dark = clamp((cast - high) * 7);
        const fine = clamp((s * scale - 14) / 26);
        const lit = 0.62 + clamp(east, -1.6, 1.6) * 0.34 - clamp(north, -1.2, 1.2) * 0.1;
        const drop = Math.min(top, ph) - sy;
        if (onLand && !land && drop > 3) {
          // The cut edge of the land: layers of earth, darker towards its foot.
          tone(x, y, fine, lit, dark);
          for (let k = 0; k < drop; k++) {
            const share = k / drop;
            const band = Math.sin(share * 17 + wander(x * 1.4, 3) * 5) * 0.11 + (wander(x * 6, share * 4) - 0.5) * 0.2;
            const at = (sy + k) * pw + px;
            const e = cliff[Math.round(clamp(0.72 - share * 0.42 + band - dark * 0.2) * 255)]!;
            outA[at] = e;
            outB[at] = share < 0.2 + wander(x * 9, 1) * 0.16 ? greenTone : e;
          }
        } else {
          // Ground that faces us fills several pixels at a step: look again at each, or its edges come out like a comb.
          const looks = onLand && drop > 1 ? Math.min(5, drop) : 1;
          for (let j = 0; j < looks; j++) {
            const share = (j + 1) / looks;
            if (looks > 1) relief.height(x, was === 0 ? y : ys[i - 1]! + (y - ys[i - 1]!) * share);
            tone(x, y, fine, lit, dark);
            const c = mist[i]! > 0 ? veil(bareTone, mist[i]!) : bareTone;
            for (let k = Math.round(drop * (1 - share)); k < Math.round(drop * (1 - j / looks)); k++) {
              const at = (sy + k) * pw + px;
              outA[at] = c;
              outB[at] = greenTone;
            }
          }
        }
        top = Math.max(0, sy);
      }
      was = high;
      land = onLand;
    }
  }
  bare.ctx.putImageData(a, 0, 0);
  green.ctx.putImageData(b, 0, 0);
  const each = (performance.now() - began) / (pw * ph);
  fineness = Math.max(0.62, Math.min(1, Math.sqrt(300 / (each * w * h))));
  return { bare: bare.canvas, green: green.canvas };
}
