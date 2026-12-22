import type { PieceId } from "@/lib/domain/arena-live/worlds/bronzes";
import { fade } from "../../stage/paint";
import { base } from "./beasts";
import type { Cast } from "./cast";

/** Things to wear, ring and sit on, and two that stand on their own feet. */
export const THINGS: Partial<Record<PieceId, (c: Cast) => void>> = {
  hornblower(c) {
    base(c, 40);
    for (const x of [-10, 2]) c.body((p) => p.roundRect(x, -28, 8, 22, 3), x - 2, x + 10);
    const kilt = c.body((p) => {
      p.moveTo(-10, -56);
      p.lineTo(-18, -22);
      p.quadraticCurveTo(0, -15, 18, -22);
      p.lineTo(10, -56);
      p.closePath();
    }, -20, 20);
    c.lattice(kilt, [-20, -46, 40, 32], 7);
    c.body((p) => {
      p.moveTo(-13, -72);
      p.quadraticCurveTo(0, -78, 13, -72);
      p.lineTo(10, -48);
      p.lineTo(-10, -48);
      p.closePath();
    }, -16, 16);
    c.collar(0, -71, 18, 7, 3);
    c.face(0, -76, 19, 19);
    c.body((p) => {
      p.moveTo(-11, -92);
      p.quadraticCurveTo(0, -112, 11, -92);
      p.closePath();
    }, -13, 13);
    c.beads([-9, -93], [9, -93], 6, 1.7);
    // The horn, held out to the side and lifted.
    c.body((p) => {
      p.moveTo(-3, -84);
      p.quadraticCurveTo(20, -80, 38, -98);
      p.lineTo(45, -88);
      p.quadraticCurveTo(22, -70, -3, -79);
      p.closePath();
    }, 0, 48);
    c.body((p) => {
      p.moveTo(11, -72);
      p.quadraticCurveTo(24, -70, 26, -80);
      p.lineTo(20, -82);
      p.quadraticCurveTo(18, -76, 11, -79);
      p.closePath();
    }, 8, 28);
  },

  stool(c) {
    const { ctx } = c;
    c.body((p) => p.ellipse(0, -7, 33, 8, 0, 0, Math.PI * 2), -36, 36, 0.2);
    // Two serpents twisted together hold the seat up.
    for (const s of [-1, 1]) {
      const twist = new Path2D(`M${s * 18} -8C${s * -26} -22 ${s * -20} -32 ${s * 2} -38C${s * 26} -44 ${s * 18} -54 ${s * -14} -62`);
      const line = (width: number, colour: string) => {
        ctx.strokeStyle = colour;
        ctx.lineWidth = width;
        ctx.stroke(twist);
      };
      line(12, c.deep);
      line(9, s > 0 ? c.mid : c.dark);
      ctx.setLineDash([3, 4]);
      line(2, fade(c.high, 0.75));
      ctx.setLineDash([]);
    }
    c.body((p) => p.roundRect(-34, -68, 68, 9, 4), -38, 38);
    c.body((p) => p.ellipse(0, -68, 34, 8, 0, 0, Math.PI * 2), -44, 60);
    c.cut((p) => p.ellipse(0, -68, 26, 5.4, 0, 0, Math.PI * 2), 1);
    c.cut((p) => p.ellipse(0, -68, 14, 2.8, 0, 0, Math.PI * 2), 1);
  },

  bell(c) {
    c.cut((p) => p.arc(0, -62, 9, Math.PI, Math.PI * 2), 5);
    const body = c.body((p) => {
      p.moveTo(-13, -60);
      p.quadraticCurveTo(0, -66, 13, -60);
      p.lineTo(24, -8);
      p.quadraticCurveTo(0, 2, -24, -8);
      p.closePath();
    }, -26, 26);
    c.lattice(body, [-26, -24, 52, 26], 7);
    c.cut((p) => {
      p.moveTo(-20.5, -25);
      p.quadraticCurveTo(0, -18, 20.5, -25);
    }, 1.6);
    c.face(0, -27, 23, 26);
    c.beads([-22, -8], [22, -8], 9, 2.4, 6);
  },

  bracelet(c) {
    c.body((p) => p.ellipse(0, -44, 30, 11, 0, 0, Math.PI * 2), -34, 34, 0.55);
    const cuff = c.body((p) => {
      p.moveTo(-30, -44);
      p.quadraticCurveTo(-26, -24, -30, -8);
      p.bezierCurveTo(-18, 5, 18, 5, 30, -8);
      p.quadraticCurveTo(26, -24, 30, -44);
      p.bezierCurveTo(18, -31, -18, -31, -30, -44);
    }, -34, 34);
    c.lattice(cuff, [-32, -44, 64, 50], 8);
    c.beads([-28, -41], [28, -41], 13, 2.3, 9.5);
    c.beads([-28, -9], [28, -9], 13, 2.3, 9.5);
    c.face(0, -8, 19, 21);
  },

  cockerel(c) {
    base(c, 48);
    for (const x of [-7, 5]) c.body((p) => p.rect(x, -24, 3.6, 18), x - 1, x + 5, 0.2);
    // Tail feathers, one behind another.
    for (let i = 0; i < 5; i++) {
      c.body((p) => {
        p.moveTo(-14, -34);
        p.bezierCurveTo(-30 - i * 2, -44 - i * 9, -40 + i * 3, -66 - i * 5, -30 + i * 7, -76 - i * 2);
        p.bezierCurveTo(-26 + i * 5, -66, -18 + i * 2, -52, -6, -44);
      }, -42 + i * 5, -4 + i * 3, 0.3 - i * 0.07);
    }
    const body = c.body((p) => {
      p.moveTo(-20, -40);
      p.bezierCurveTo(-14, -16, 18, -16, 23, -40);
      p.bezierCurveTo(25, -58, 25, -72, 18, -82);
      p.bezierCurveTo(12, -90, 2, -84, 4, -74);
      p.bezierCurveTo(4, -58, -4, -50, -20, -40);
    }, -24, 30);
    c.ctx.save();
    c.ctx.clip(body);
    c.cut((p) => {
      for (let row = 0; row < 9; row++) {
        for (let x = -20 + (row % 2) * 4; x < 28; x += 8) {
          p.moveTo(x + 3.9, -75 + row * 7);
          p.arc(x, -76 + row * 7, 4, 0.2, Math.PI - 0.2);
        }
      }
    }, 0.9);
    c.ctx.restore();
    c.body((p) => {
      p.moveTo(2, -82);
      for (let i = 0; i < 4; i++) p.quadraticCurveTo(2 + i * 5, -98, 6 + i * 4.6, -87);
      p.closePath();
    }, 0, 24);
    c.body((p) => {
      p.moveTo(20, -80);
      p.lineTo(32, -74);
      p.lineTo(20, -71);
      p.closePath();
    }, 18, 34);
    c.body((p) => p.ellipse(20, -65, 3.4, 6, 0, 0, Math.PI * 2), 16, 25);
    c.bead(14, -77, 2.3);
  },
};
