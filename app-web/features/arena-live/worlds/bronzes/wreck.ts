import { seededRng } from "@/lib/domain/utme/random";
import type { Ctx, Palette } from "../../stage/types";
import type { Layout } from "./layout";
import type { Tone } from "./reef";

/** The ship that carried the bronzes: broken across the middle, leaning, with her masts still up. */
export function paintWreck(ctx: Ctx, l: Layout, tone: Tone, pal: Palette): void {
  const wide = l.right - l.left;
  const s = Math.min(wide / 900, l.step / 96);
  const rng = seededRng("wreck");
  const y0 = l.floor - l.step * 0.12;
  const wood = (y: number, k = 0) => tone(k ? pal.wreck! : pal.timber!, y);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";

  const half = (cx: number, tilt: number, bow: boolean) => {
    ctx.save();
    ctx.translate(cx, y0);
    ctx.rotate(tilt);
    ctx.scale(s * (bow ? 1 : -1), s);
    const hull = new Path2D(bow ? "M-250 -196C-236 -120 -206 -40 -150 6L96 20C80 -20 104 -52 84 -86C100 -112 86 -130 92 -150L-150 -142C-190 -146 -226 -170 -250 -196Z" : "M-196 -176C-204 -110 -190 -30 -150 8L110 20C96 -14 118 -40 98 -78C112 -104 100 -122 106 -140L-110 -132L-114 -170Z");
    // Masts and what is left of the rigging, behind the hull.
    ctx.strokeStyle = wood(y0 - 300 * s, 1);
    for (const [mx, tall, lean] of bow ? [[-92, 330, -16], [26, 246, 10]] : [[-20, 288, 34]]) {
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(mx!, -120);
      ctx.lineTo(mx! + lean!, -120 - tall!);
      ctx.stroke();
      ctx.lineWidth = 6;
      for (const k of [0.52, 0.82]) {
        const [yx, yy, half2] = [mx! + lean! * k, -120 - tall! * k, 78 * (1.25 - k)];
        ctx.beginPath();
        ctx.moveTo(yx - half2, yy + 12);
        ctx.lineTo(yx + half2, yy - 10);
        ctx.stroke();
      }
      ctx.lineWidth = 1.8;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(mx! + lean!, -120 - tall! * 0.96);
          ctx.quadraticCurveTo(mx! + side * 40, -120 - tall! * 0.4 + i * 9, mx! + side * (46 + i * 13), -138);
          ctx.stroke();
        }
      }
      // A rag of sail.
      ctx.fillStyle = tone(pal.sand!, y0 - 280 * s);
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(mx! + lean! * 0.8 - 30, -120 - tall! * 0.78);
      ctx.quadraticCurveTo(mx! + 8, -120 - tall! * 0.62, mx! + 34, -120 - tall! * 0.8);
      ctx.lineTo(mx! + 26, -120 - tall! * 0.56);
      ctx.lineTo(mx! + 6, -120 - tall! * 0.63);
      ctx.lineTo(mx! - 16, -120 - tall! * 0.5);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (bow) {
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-226, -176);
      ctx.lineTo(-334, -238);
      ctx.stroke();
    }
    ctx.fillStyle = wood(y0 - 80 * s);
    ctx.fill(hull);
    ctx.save();
    ctx.clip(hull);
    for (let i = 0; i < 15; i++) {
      ctx.strokeStyle = wood(y0 - 60 * s, 1);
      ctx.lineWidth = i % 5 === 2 ? 4.4 : 1.7;
      ctx.beginPath();
      ctx.moveTo(-262, -190 + i * 14.5);
      ctx.quadraticCurveTo(-120, -132 + i * 12, 130, -140 + i * 12);
      ctx.stroke();
      const x = -190 + i * 22 + rng() * 8;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x, -150);
      ctx.lineTo(x + 10, 20);
      ctx.stroke();
    }
    ctx.fillStyle = wood(y0, 1);
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.roundRect(-150 + i * 40, -104 + i * 1.6, 17, 15, 3);
      ctx.fill();
    }
    ctx.restore();
    // Ribs where she broke.
    ctx.strokeStyle = wood(y0 - 60 * s);
    ctx.lineWidth = 7;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(82 + i * 19, 18);
      ctx.quadraticCurveTo(128 + i * 19, -40, 96 + i * 17, -118 + i * 15 + rng() * 14);
      ctx.stroke();
    }
    ctx.restore();
  };
  half(l.left + wide * 0.27, 0.1, true);
  half(l.left + wide * 0.8, -0.13, false);
  ctx.restore();
}
