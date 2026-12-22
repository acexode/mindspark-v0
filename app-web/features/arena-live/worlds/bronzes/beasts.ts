import type { PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import { fade } from "../../stage/paint";
import type { Cast } from "./cast";

/** Animals and riders. Each is drawn standing on 0,0, between 50 and 116 tall. */

export function base(c: Cast, w: number, h = 7): void {
  c.body((p) => p.roundRect(-w / 2, -h, w, h, 2), -w * 0.6, w * 0.6, 0.12);
  c.cut((p) => {
    for (let x = -w / 2 + 3; x < w / 2 - 7; x += 7) {
      p.moveTo(x, -h + 2);
      p.lineTo(x + 3.5, -2);
      p.lineTo(x + 7, -h + 2);
    }
  }, 0.8);
}

function bird(c: Cast, x: number, y: number, s: number, dir: number): void {
  c.body((p) => {
    p.moveTo(x - dir * 9 * s, y - 2 * s);
    p.quadraticCurveTo(x - dir * s, y - s, x + dir * 3 * s, y - 9 * s);
    p.quadraticCurveTo(x + dir * 7 * s, y - 13 * s, x + dir * 13 * s, y - 7 * s);
    p.lineTo(x + dir * 8 * s, y - 6 * s);
    p.quadraticCurveTo(x + dir * 7 * s, y + 3 * s, x - dir * s, y + 3 * s);
    p.closePath();
  }, x - 10 * s, x + 12 * s);
}

export const BEASTS: Partial<Record<PieceId, (c: Cast) => void>> = {
  leopard(c) {
    const { ctx } = c;
    base(c, 92);
    for (const x of [-22, 21]) c.body((p) => p.roundRect(x, -34, 9, 28, 4), x - 4, x + 12, 0.4);
    const tail = new Path2D("M-33 -44C-52 -48 -48 -82 -28 -78");
    c.cut(tail, 6.4);
    ctx.strokeStyle = c.mid;
    ctx.lineWidth = 4;
    ctx.stroke(tail);
    const body = c.body((p) => {
      p.moveTo(-36, -8);
      p.lineTo(-37, -36);
      p.bezierCurveTo(-38, -60, -16, -58, 2, -56);
      p.bezierCurveTo(12, -58, 20, -64, 28, -60);
      p.lineTo(35, -8);
      p.lineTo(24, -8);
      p.quadraticCurveTo(24, -28, 15, -33);
      p.lineTo(-14, -33);
      p.quadraticCurveTo(-25, -28, -26, -8);
      p.closePath();
    }, -44, 46);
    ctx.save();
    ctx.clip(body);
    for (let i = 0; i < 63; i++) {
      const [x, y] = [-37 + (i % 9) * 8.6 + (Math.floor(i / 9) % 2) * 4.3, -56 + Math.floor(i / 9) * 7.6 + (i % 3)];
      c.cut((p) => p.arc(x, y, 2.6, 0.4, 5.6), 1.2);
      ctx.fillStyle = fade(c.deep, 0.75);
      ctx.fillRect(x - 0.7, y - 0.7, 1.5, 1.5);
    }
    ctx.restore();
    for (const [x, tip] of [[20, -0.5], [31, 0.35]] as const) c.body((p) => p.ellipse(x, -83, 3.6, 5.2, tip, 0, Math.PI * 2), x - 5, x + 5);
    // A broad head and a heavy jaw, open to show the teeth.
    c.body((p) => {
      p.moveTo(15, -60);
      p.bezierCurveTo(12, -78, 20, -86, 30, -84);
      p.quadraticCurveTo(37, -82, 41, -75);
      p.quadraticCurveTo(52, -75, 53, -69);
      p.quadraticCurveTo(53, -65, 49, -65);
      p.lineTo(38, -64);
      p.lineTo(49, -60);
      p.quadraticCurveTo(48, -53, 39, -53);
      p.quadraticCurveTo(26, -50, 15, -60);
    }, 10, 54);
    ctx.fillStyle = c.pal.paper!;
    for (const [x, y, d] of [[48, -65, 4], [43, -64.6, 2.6], [46, -60.4, -3.4]] as const) {
      ctx.beginPath();
      ctx.moveTo(x - 1.6, y);
      ctx.lineTo(x + 1.6, y);
      ctx.lineTo(x, y + d);
      ctx.fill();
    }
    c.bead(35, -75, 2.6);
    c.cut((p) => {
      for (let k = 0; k < 3; k++) {
        p.moveTo(33 - k, -68 + k * 3.4);
        p.lineTo(24 - k, -70 + k * 4.4);
      }
      p.moveTo(18, -74);
      p.arc(17, -74, 1.4, 0, 6);
      p.moveTo(25, -79);
      p.arc(24, -79, 1.4, 0, 6);
    }, 1.2);
    c.beads([19, -57], [31, -50], 5, 2.2);
  },

  rider(c) {
    base(c, 76);
    for (const x of [-20, 12]) c.body((p) => p.roundRect(x, -28, 6, 22, 2), x - 2, x + 9, 0.4);
    c.body((p) => {
      p.moveTo(-30, -7);
      p.lineTo(-30, -34);
      p.quadraticCurveTo(-29, -50, -10, -48);
      p.lineTo(12, -48);
      p.quadraticCurveTo(20, -66, 30, -74);
      p.lineTo(33, -81);
      p.lineTo(36, -74);
      p.quadraticCurveTo(46, -64, 46, -56);
      p.quadraticCurveTo(42, -51, 37, -55);
      p.quadraticCurveTo(31, -54, 27, -38);
      p.lineTo(26, -7);
      p.lineTo(19, -7);
      p.quadraticCurveTo(19, -26, 12, -29);
      p.lineTo(-14, -29);
      p.quadraticCurveTo(-22, -24, -22, -7);
      p.closePath();
    }, -36, 44);
    c.cut((p) => {
      p.moveTo(-30, -44);
      p.quadraticCurveTo(-42, -40, -38, -20);
    }, 4);
    c.cut((p) => {
      for (let i = 0; i < 5; i++) {
        p.moveTo(14 + i * 3.4, -52 - i * 4.6);
        p.lineTo(21 + i * 3, -49 - i * 4.6);
      }
      p.moveTo(34, -58);
      p.quadraticCurveTo(20, -56, 6, -58);
    }, 1.2);
    c.bead(36, -67, 1.8);
    // The rider: feather headdress, spear upright.
    c.body((p) => p.roundRect(-5, -50, 8, 25, 3), -7, 6);
    c.body((p) => {
      p.moveTo(-12, -46);
      p.lineTo(-10, -72);
      p.quadraticCurveTo(-1, -77, 8, -72);
      p.lineTo(9, -46);
      p.closePath();
    }, -15, 14);
    c.cut((p) => {
      p.moveTo(-11, -62);
      p.lineTo(9, -62);
      p.moveTo(-11, -54);
      p.lineTo(9, -54);
    }, 1);
    c.face(-1, -72, 16, 16);
    c.body((p) => {
      p.moveTo(-11, -85);
      p.lineTo(-13, -100);
      p.lineTo(-6, -94);
      p.lineTo(-1, -106);
      p.lineTo(4, -94);
      p.lineTo(11, -100);
      p.lineTo(9, -85);
      p.closePath();
    }, -15, 14);
    c.body((p) => p.rect(-21, -104, 2.6, 78), -22, -17);
    c.body((p) => {
      p.moveTo(-24.5, -102);
      p.lineTo(-19.7, -116);
      p.lineTo(-15, -102);
      p.closePath();
    }, -26, -14);
    c.body((p) => p.roundRect(-22, -66, 13, 6, 3), -24, -6);
  },

  tree(c) {
    base(c, 44, 8);
    c.body((p) => p.roundRect(-3, -84, 6, 78, 2), -5, 5);
    for (const [y, w] of [[-34, 30], [-60, 23]] as const) {
      c.cut((p) => {
        p.moveTo(-w, y - 14);
        p.quadraticCurveTo(-w + 4, y, 0, y);
        p.quadraticCurveTo(w - 4, y, w, y - 14);
      }, 4);
      c.beads([-w + 8, y - 1], [w - 8, y - 1], 5, 2, 2);
      bird(c, -w, y - 16, 0.95, -1);
      bird(c, w, y - 16, 0.95, 1);
    }
    c.bead(0, -84, 5);
    bird(c, 0, -91, 1.5, 1);
    c.body((p) => p.ellipse(0, -46, 6, 4, 0, 0, Math.PI * 2), -7, 7);
  },

  python(c) {
    const head = c.body((p) => {
      p.moveTo(-15, 0);
      p.bezierCurveTo(-13, -28, -34, -44, -31, -66);
      p.bezierCurveTo(-28, -90, -12, -98, 0, -98);
      p.bezierCurveTo(12, -98, 28, -90, 31, -66);
      p.bezierCurveTo(34, -44, 13, -28, 15, 0);
      p.closePath();
    }, -34, 34);
    c.lattice(head, [-36, -60, 72, 60], 8);
    c.body((p) => {
      p.moveTo(-22, -72);
      p.quadraticCurveTo(-14, -96, 0, -96);
      p.quadraticCurveTo(14, -96, 22, -72);
      p.quadraticCurveTo(0, -60, -22, -72);
    }, -28, 28);
    for (const s of [-1, 1]) {
      c.bead(s * 18, -70, 5.6);
      c.ctx.fillStyle = c.deep;
      c.ctx.fillRect(s * 18 - 1, -73.5, 2, 7);
      c.cut((p) => p.ellipse(s * 6, -88, 1.8, 1.2, 0, 0, Math.PI * 2), 1);
      c.body((p) => {
        p.moveTo(s * 26, -60);
        p.lineTo(s * 22, -46);
        p.lineTo(s * 18, -58);
      }, s * 22 - 6, s * 22 + 6);
    }
    c.cut((p) => {
      p.moveTo(-28, -62);
      p.quadraticCurveTo(0, -50, 28, -62);
    }, 2.2);
  },
};
