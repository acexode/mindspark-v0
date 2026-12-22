import { fade, mix } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

/** One tapering arm along a curve, its end rolled up by `curl` radians, with suckers along the inside. */
export function arm(ctx: Ctx, pal: Palette, a: [number, number], b: [number, number], c: [number, number], thick: number, curl: number, light: string, lit: number): void {
  const N = 22;
  const spine: Array<[number, number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const k = i / N;
    spine.push([(1 - k) ** 2 * a[0] + 2 * k * (1 - k) * b[0] + k * k * c[0], (1 - k) ** 2 * a[1] + 2 * k * (1 - k) * b[1] + k * k * c[1], thick * (0.2 + 0.8 * (1 - k) ** 0.9)]);
  }
  const last = spine[N]!;
  const before = spine[N - 1]!;
  let angle = Math.atan2(last[1] - before[1], last[0] - before[0]);
  let [px, py] = [last[0], last[1]];
  for (let i = 1; i <= 14; i++) {
    angle += (curl / 14) * (0.6 + i * 0.09);
    const d = thick * 0.21 * (1 - i * 0.035);
    px += Math.cos(angle) * d;
    py += Math.sin(angle) * d;
    spine.push([px, py, thick * 0.2 * (1 - i / 17)]);
  }
  const edge = (s: number) => spine.map(([x, y, w], i): [number, number] => {
    const [q, r] = [spine[Math.max(0, i - 1)]!, spine[Math.min(spine.length - 1, i + 1)]!];
    const len = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
    return [x - ((r[1] - q[1]) / len) * w * 0.5 * s, y + ((r[0] - q[0]) / len) * w * 0.5 * s];
  });
  const [one, two] = [edge(1), edge(-1)];
  ctx.beginPath();
  one.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  for (let i = two.length - 1; i >= 0; i--) ctx.lineTo(two[i]![0], two[i]![1]);
  ctx.closePath();
  ctx.fillStyle = mix(pal.guardian!, pal.sea2!, 0.34);
  ctx.fill();
  // The side turned from the light, then the edge that catches it.
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = fade(pal.sea4!, 0.34);
  ctx.beginPath();
  (curl > 0 ? one : two).forEach(([x, y], i) => {
    const mid = spine[i]!;
    const [px2, py2] = [x + (mid[0] - x) * 0.3, y + (mid[1] - y) * 0.3];
    if (i) ctx.lineTo(px2, py2);
    else ctx.moveTo(px2, py2);
  });
  ctx.lineWidth = thick * 0.1;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = fade(light, 0.14 + lit * 0.4);
  ctx.beginPath();
  (curl > 0 ? two : one).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  const inner = curl > 0 ? one : two;
  for (let i = 2; i < inner.length - 3; i += 2) {
    const [x, y, w] = spine[i]!;
    const [ix, iy] = [x + (inner[i]![0] - x) * 0.55, y + (inner[i]![1] - y) * 0.55];
    const r = Math.max(1, w * 0.17);
    ctx.fillStyle = fade(mix(light, pal.guardian!, 0.35), 0.25 + lit * 0.5);
    ctx.beginPath();
    ctx.arc(ix, iy, r, 0, Math.PI * 2);
    ctx.fill();
    if (r < 2.4) continue;
    ctx.fillStyle = fade(pal.sea4!, 0.55);
    ctx.beginPath();
    ctx.arc(ix, iy, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}
