import type { PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import { fade, mix } from "../../stage/paint";
import type { Cast } from "./cast";

/** The great pieces and the flat ones. Each is drawn standing on 0,0, about 100 tall. */

function rosette(c: Cast, x: number, y: number, r: number): void {
  c.cut((p) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const [px, py] = [x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.55];
      p.moveTo(px + Math.cos(a) * r * 0.5, py + Math.sin(a) * r * 0.5);
      p.ellipse(px, py, r * 0.5, r * 0.28, a, 0, Math.PI * 2);
    }
  }, 0.8);
}

function slab(c: Cast, w: number, h: number): void {
  c.body((p) => p.roundRect(-w / 2, -h, w, h, 3), -w * 0.62, w * 0.9);
  const inner = new Path2D();
  inner.rect(-w / 2 + 6, -h + 6, w - 12, h - 12);
  c.ctx.fillStyle = fade(c.deep, 0.34);
  c.ctx.fill(inner);
  c.cut(inner, 1.1);
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    c.ctx.fillStyle = c.deep;
    c.ctx.beginPath();
    c.ctx.arc(x * (w / 2 - 3.2), -h / 2 + y * (h / 2 - 3.2), 1.3, 0, Math.PI * 2);
    c.ctx.fill();
  }
  for (let x = -w / 2 + 14; x < w / 2 - 8; x += 13) for (let y = -h + 14; y < -8; y += 13) rosette(c, x, y, 5);
}

function strands(c: Cast, x: number, top: number, bottom: number): void {
  for (const s of [-1, 1]) for (const k of [0, 1]) c.beads([s * (x + k * 4.6), top], [s * (x + 1 + k * 5), bottom - k * 4], Math.round((bottom - top) / 4.4), 2);
}

export const HEADS: Partial<Record<PieceId, (c: Cast) => void>> = {
  queen(c) {
    // The tall peaked hair in its net of beads, leaning forward at the tip.
    const hair = c.body((p) => {
      p.moveTo(-25, -54);
      p.bezierCurveTo(-30, -78, -18, -100, 6, -112);
      p.bezierCurveTo(12, -115, 17, -110, 13, -104);
      p.bezierCurveTo(24, -88, 28, -72, 25, -54);
      p.quadraticCurveTo(0, -66, -25, -54);
    }, -30, 30);
    c.lattice(hair, [-32, -118, 66, 70], 7);
    c.collar(0, 0, 54, 27, 6);
    c.face(0, -22, 45, 41);
    c.body((p) => {
      p.moveTo(-26, -57);
      p.quadraticCurveTo(0, -70, 26, -57);
      p.lineTo(25, -51.5);
      p.quadraticCurveTo(0, -64, -25, -51.5);
      p.closePath();
    }, -28, 28);
    c.beads([-23, -55], [23, -55], 12, 1.9, -6.2);
    strands(c, 24, -50, -18);
  },

  king(c) {
    c.collar(0, 0, 60, 31, 7);
    const cap = c.body((p) => {
      p.moveTo(-26, -60);
      p.bezierCurveTo(-30, -84, -14, -95, 0, -95);
      p.bezierCurveTo(14, -95, 30, -84, 26, -60);
      p.closePath();
    }, -30, 30);
    c.lattice(cap, [-32, -98, 66, 44], 6.4);
    // Two wings standing up from the crown.
    for (const s of [-1, 1]) {
      c.body((p) => {
        p.moveTo(s * 27, -62);
        p.bezierCurveTo(s * 33, -80, s * 34, -92, s * 28, -105);
        p.quadraticCurveTo(s * 24, -111, s * 20, -103);
        p.bezierCurveTo(s * 18, -94, s * 20, -82, s * 19, -66);
        p.closePath();
      }, s * 26 - 11, s * 26 + 10);
      c.cut((p) => {
        for (let k = 0; k < 5; k++) {
          p.moveTo(s * 20.5, -72 - k * 6);
          p.lineTo(s * 25.5, -76 - k * 6);
          p.lineTo(s * 31, -72 - k * 6);
        }
      }, 0.9);
    }
    c.body((p) => p.roundRect(-3.4, -112, 6.8, 20, 3), -4, 4);
    c.bead(0, -114, 4);
    c.face(0, -25, 47, 40);
    c.body((p) => p.roundRect(-27, -66, 54, 7.5, 3), -30, 30);
    c.beads([-24, -62.2], [24, -62.2], 12, 2.1);
    for (const s of [-1, 1]) {
      c.bead(s * 27, -61, 5);
      rosette(c, s * 27, -61, 4);
    }
    strands(c, 26, -53, -20);
  },

  tusk(c) {
    const { ctx, pal } = c;
    // A carved tusk rising out of the crown, ivory against the bronze.
    const ivory = new Path2D();
    ivory.moveTo(-9, -50);
    ivory.bezierCurveTo(-16, -82, -10, -110, 23, -127);
    ivory.bezierCurveTo(26, -128, 27, -125, 25, -123);
    ivory.bezierCurveTo(6, -106, 4, -80, 10, -50);
    ivory.closePath();
    const g = ctx.createLinearGradient(-16, 0, 22, 0);
    g.addColorStop(0, mix(pal.paper!, c.dark, 0.5));
    g.addColorStop(0.4, pal.paper!);
    g.addColorStop(1, mix(pal.paper!, c.dark, 0.62));
    ctx.fillStyle = g;
    ctx.fill(ivory);
    ctx.save();
    ctx.clip(ivory);
    ctx.strokeStyle = fade(c.dark, 0.75);
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      const y = -56 - i * 8;
      ctx.beginPath();
      ctx.moveTo(-20, y + 2);
      ctx.quadraticCurveTo(0, y - 5, 26, y - 8);
      ctx.stroke();
      for (let k = -14; k < 24; k += 6) {
        ctx.beginPath();
        ctx.arc(k + (i % 2) * 3, y - 5, 1.7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.strokeStyle = c.deep;
    ctx.lineWidth = 1.7;
    ctx.stroke(ivory);
    c.collar(0, 0, 52, 22, 5);
    const cap = c.body((p) => {
      p.moveTo(-23, -46);
      p.quadraticCurveTo(-22, -64, 0, -65);
      p.quadraticCurveTo(22, -64, 23, -46);
      p.closePath();
    }, -26, 26);
    c.lattice(cap, [-26, -68, 54, 26], 6);
    c.face(0, -18, 41, 33);
    c.body((p) => p.roundRect(-24, -52, 48, 6.5, 3), -27, 27);
    c.beads([-21, -48.8], [21, -48.8], 11, 1.9);
    strands(c, 23, -44, -15);
  },

  plaque(c) {
    slab(c, 70, 100);
    // A warrior with a shield and a raised sword.
    c.body((p) => p.roundRect(-9, -27, 8, 22, 3), -11, 11);
    c.body((p) => p.roundRect(2, -27, 8, 22, 3), -4, 14);
    c.body((p) => {
      p.moveTo(-15, -22);
      p.quadraticCurveTo(-11, -42, -12, -58);
      p.quadraticCurveTo(0, -63, 13, -58);
      p.quadraticCurveTo(12, -42, 16, -22);
      p.quadraticCurveTo(0, -17, -15, -22);
    }, -18, 18);
    c.cut((p) => {
      for (let y = -27; y > -42; y -= 5) {
        p.moveTo(-13, y);
        p.quadraticCurveTo(0, y + 4, 14, y);
      }
    }, 1);
    c.body((p) => p.roundRect(13, -76, 6.5, 24, 3), 11, 22);
    c.body((p) => {
      p.moveTo(14, -73);
      p.quadraticCurveTo(28, -80, 25, -94);
      p.quadraticCurveTo(15, -92, 12, -76);
      p.closePath();
    }, 10, 28);
    c.collar(0, -57, 21, 8, 3);
    c.face(0, -62, 19, 19);
    c.body((p) => {
      p.moveTo(-12, -78);
      p.lineTo(-8, -92);
      p.quadraticCurveTo(0, -97, 8, -92);
      p.lineTo(12, -78);
      p.closePath();
    }, -14, 14);
    c.beads([-9.5, -79.5], [9.5, -79.5], 7, 1.5);
    const shield = c.body((p) => {
      p.moveTo(-29, -62);
      p.quadraticCurveTo(-19, -66, -9, -62);
      p.lineTo(-10, -34);
      p.quadraticCurveTo(-19, -24, -28, -34);
      p.closePath();
    }, -31, -6);
    c.lattice(shield, [-30, -66, 24, 42], 6);
    c.bead(0, -47, 3.4);
  },

  fish(c) {
    slab(c, 78, 70);
    const fish = c.body((p) => {
      p.moveTo(-30, -26);
      p.bezierCurveTo(-26, -52, 4, -58, 18, -38);
      p.lineTo(31, -52);
      p.quadraticCurveTo(26, -36, 32, -20);
      p.lineTo(18, -30);
      p.bezierCurveTo(6, -14, -14, -8, -30, -26);
    }, -36, 36);
    c.lattice(fish, [-14, -58, 34, 50], 6);
    c.cut((p) => {
      p.moveTo(-14, -44);
      p.quadraticCurveTo(-7, -30, -15, -16);
    }, 1.4);
    // Barbels, curling like a mudfish's.
    for (const [x, y, d] of [[-29, -30, -1], [-29, -22, 1]] as const) {
      c.cut((p) => {
        p.moveTo(x, y);
        p.bezierCurveTo(x - 9, y + d * 4, x - 6, y + d * 16, x + 2, y + d * 13);
      }, 1.8);
    }
    c.bead(-20, -33, 3);
  },

  pendant(c) {
    // A small mask to be worn at the hip, with loops of bells below.
    for (let i = -3; i <= 3; i++) {
      c.cut((p) => {
        p.moveTo(i * 6, -22);
        p.lineTo(i * 7, -9);
      }, 1.2);
      c.bead(i * 7.2, -6, 3.2);
    }
    const ruff = c.body((p) => {
      p.moveTo(-28, -50);
      p.bezierCurveTo(-32, -22, -12, -14, 0, -14);
      p.bezierCurveTo(12, -14, 32, -22, 28, -50);
      p.closePath();
    }, -32, 32);
    c.lattice(ruff, [-32, -52, 64, 40], 6);
    c.face(0, -21, 40, 42);
    c.body((p) => {
      p.moveTo(-23, -57);
      p.bezierCurveTo(-22, -78, 22, -78, 23, -57);
      p.quadraticCurveTo(0, -66, -23, -57);
    }, -26, 26);
    c.beads([-19, -63], [19, -63], 9, 2.4, -5);
    c.cut((p) => p.arc(0, -78, 6, Math.PI * 0.9, Math.PI * 2.1), 3);
  },
};
