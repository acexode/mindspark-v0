import { seededRng } from "@/lib/domain/utme/random";
import { fade, glow, mix } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

/** West Africa from orbit, at night: the real coast and the real towns, bent round the edge of the world. */

type Place = [lon: number, lat: number];

const COAST: Place[] = [
  [-17, 34], [-16.5, 19], [-17.5, 14.7], [-16.7, 13], [-16.8, 12.3], [-15, 11], [-13.7, 9.5], [-13.2, 8.5], [-11.4, 6.7], [-9, 5], [-7.5, 4.4], [-5, 5.1], [-3, 5.1], [-2, 4.75], [0, 5.6],
  [1.2, 6.1], [2.5, 6.35], [4.3, 6.4], [5, 5.7], [5.4, 5.1], [6, 4.3], [7, 4.4], [8.3, 4.5], [8.8, 4.6], [9.5, 4], [9.7, 3], [9.4, 0.7], [9, -1], [11, -4], [12.2, -6], [14, -12],
  // The rest of Africa, and back along the horizon.
  [44, -12], [50, 0], [52, 12], [48, 22], [40, 30], [30, 33], [20, 34], [10, 34], [0, 34], [-9, 34],
];
/** Towns by how much light they make. */
const TOWNS: Array<[...Place, number]> = [
  [3.4, 6.55, 10], [3.9, 7.4, 6], [7.5, 9.05, 6], [8.5, 12, 7], [7.45, 10.5, 4.5], [7.7, 11.1, 3], [7, 4.85, 5.5], [5.6, 6.35, 4.5], [7.5, 6.45, 4], [6.8, 6.15, 4], [4.55, 8.5, 3], [5.25, 13.05, 2.5], [13.15, 11.85, 2.5], [8.9, 9.9, 3], [12.5, 9.2, 2],
  [-0.2, 5.6, 6.5], [-1.6, 6.7, 4], [-4, 5.35, 6.5], [1.2, 6.15, 3.5], [2.4, 6.4, 4], [-1.5, 12.35, 3.5], [2.1, 13.5, 2.5], [-8, 12.65, 3.5], [-17.4, 14.7, 5], [-13.6, 9.6, 3.5], [-13.2, 8.45, 2.5], [-10.8, 6.3, 2.5], [9.7, 4.05, 4.5], [11.5, 3.85, 4], [9.45, 0.4, 3], [15, 12.1, 2.5], [15.3, -4.3, 4],
];
const ROADS: Place[][] = [
  [[3.4, 6.55], [3.9, 7.4], [4.55, 8.5], [6.5, 9.6], [7.45, 10.5], [8.5, 12]],
  [[3.4, 6.55], [5.6, 6.35], [6.8, 6.15], [7.5, 6.45], [8.5, 7.7], [7.5, 9.05], [7.45, 10.5]],
  [[7, 4.85], [7.4, 5.5], [7.5, 6.45]],
  [[8.5, 12], [10.8, 11.8], [13.15, 11.85]],
  [[-4, 5.35], [-1.7, 4.95], [-0.2, 5.6], [1.2, 6.15], [2.4, 6.4], [3.4, 6.55]],
  [[-0.2, 5.6], [-1.6, 6.7], [-0.9, 9.4], [-1.5, 12.35]],
];
const NIGER: Place[] = [[-8, 12.65], [-4.2, 14.5], [-1, 16.7], [0.3, 16], [2.1, 13.5], [3.7, 11.6], [4.6, 9.9], [6.7, 7.8], [6.7, 6.1], [6.3, 4.6]];

const HERE: Place = [2.2, 19.5];
const RAD = Math.PI / 180;

export function drawEarth(ctx: Ctx, w: number, h: number, top: number, pal: Palette): void {
  const radius = Math.max(w * 1.12, 820);
  const [cx, cy] = [w * 0.5, top + radius];
  /** On to the edge of the world; anything beyond it is brought back to the edge. */
  const at = ([lon, lat]: Place): { x: number; y: number; seen: boolean } => {
    const [d, p, p0] = [(lon - HERE[0]) * RAD, lat * RAD, HERE[1] * RAD];
    let across = Math.cos(p) * Math.sin(d);
    let up = Math.sin(p) * Math.sin(p0) + Math.cos(p) * Math.cos(p0) * Math.cos(d);
    const near = Math.sin(p0) * Math.cos(p) * Math.cos(d) - Math.cos(p0) * Math.sin(p);
    if (near < 0) {
      const len = Math.hypot(across, up);
      [across, up] = [across / len, up / len];
    }
    return { x: cx + across * radius, y: cy - up * radius, seen: near > 0.01 };
  };
  const trace = (places: Place[]) => {
    ctx.beginPath();
    places.forEach((p, i) => {
      const { x, y } = at(p);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
  };

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = mix(pal.earth!, pal.space1!, 0.62);
  ctx.fill();
  ctx.clip();
  const depth = ctx.createLinearGradient(0, top, 0, top + Math.min(h - top, radius * 0.24));
  depth.addColorStop(0, fade(pal.earth!, 0.95));
  depth.addColorStop(0.3, fade(pal.earth!, 0.4));
  depth.addColorStop(1, fade(pal.space1!, 0.55));
  ctx.fillStyle = depth;
  ctx.fillRect(0, top, w, h - top);

  trace(COAST);
  ctx.closePath();
  const land = ctx.createLinearGradient(0, top, 0, top + radius * 0.1);
  land.addColorStop(0, mix(pal.land!, pal.earth!, 0.55));
  land.addColorStop(0.35, mix(pal.land!, pal.space2!, 0.62));
  land.addColorStop(1, mix(pal.land!, pal.space1!, 0.72));
  ctx.fillStyle = land;
  ctx.fill();
  ctx.strokeStyle = fade(pal.earth2!, 0.4);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  trace(NIGER);
  ctx.strokeStyle = fade(pal.earth2!, 0.3);
  ctx.lineWidth = 1;
  ctx.stroke();

  lights(ctx, at, pal);
  clouds(ctx, cx, cy, radius, w, pal);
  ctx.restore();
  air(ctx, cx, cy, radius, w, pal);
}

function lights(ctx: Ctx, at: (p: Place) => { x: number; y: number; seen: boolean }, pal: Palette): void {
  const rng = seededRng("sky:lights");
  const dot = (p: Place, size: number, alpha: number) => {
    const { x, y, seen } = at(p);
    if (!seen) return;
    ctx.fillStyle = fade(pal.window!, alpha);
    ctx.fillRect(x - size / 2, y - size / 2, size, size);
  };
  for (const road of ROADS) {
    road.slice(1).forEach((b, i) => {
      const a = road[i]!;
      for (let k = 0; k < 1; k += 0.035) dot([a[0] + (b[0] - a[0]) * k + (rng() - 0.5) * 0.12, a[1] + (b[1] - a[1]) * k + (rng() - 0.5) * 0.12], 1 + rng() * 0.7, 0.35 + rng() * 0.5);
    });
  }
  for (const [lon, lat, size] of TOWNS) {
    const { x, y, seen } = at([lon, lat]);
    if (!seen) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.5);
    glow(ctx, 0, 0, size * 5.2, pal.sun2!, 0.5);
    glow(ctx, 0, 0, size * 2.4, pal.window!, 0.9);
    ctx.restore();
    for (let i = 0; i < size * 7; i++) {
      const [a, r] = [rng() * Math.PI * 2, rng() ** 1.7 * size * 0.21];
      dot([lon + Math.cos(a) * r, lat + Math.sin(a) * r * 1.1], 1 + rng() * 1.1, 0.5 + rng() * 0.5);
    }
  }
}

function clouds(ctx: Ctx, cx: number, cy: number, radius: number, w: number, pal: Palette): void {
  const rng = seededRng("sky:clouds");
  for (let i = 0; i < 15; i++) {
    const a = (rng() - 0.5) * (w / radius) * 1.05;
    const drop = 0.004 + rng() ** 1.4 * 0.08;
    const r = radius * (1 - drop);
    const [x, y] = [cx + Math.sin(a) * r, cy - Math.cos(a) * r];
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.translate(x + (rng() - 0.5) * 130, y + (rng() - 0.5) * 6);
      ctx.rotate(a);
      ctx.scale(1, 0.05 + drop * 1.1);
      glow(ctx, 0, 0, 40 + rng() * 70, pal.earth2!, 0.17);
      ctx.restore();
    }
  }
}

/** The thin blue line everything lives under. */
function air(ctx: Ctx, cx: number, cy: number, radius: number, w: number, pal: Palette): void {
  const [inner, outer] = [radius - 30, radius + 52];
  const g = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  const edge = (radius - inner) / (outer - inner);
  g.addColorStop(0, fade(pal.earth2!, 0));
  g.addColorStop(edge * 0.8, fade(pal.earth2!, 0.3));
  g.addColorStop(edge, fade(mix(pal.earth2!, pal.spark!, 0.5), 0.95));
  g.addColorStop(edge + 0.05, fade(pal.earth2!, 0.5));
  g.addColorStop(edge + 0.24, fade(pal.earth!, 0.24));
  g.addColorStop(1, fade(pal.earth!, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, outer, 0, Math.PI * 2);
  ctx.arc(cx, cy, inner, 0, Math.PI * 2, true);
  ctx.fill();
  // Brightest right under the sun.
  ctx.save();
  ctx.translate(w * 0.5, cy - radius);
  ctx.scale(1, 0.1);
  glow(ctx, 0, 0, w * 0.34, pal.spark!, 0.55);
  ctx.restore();
}
