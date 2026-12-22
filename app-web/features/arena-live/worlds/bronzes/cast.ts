import { fade, mix } from "../../stage/paint";
import type { Ctx, Palette } from "../../stage/types";

export type Pt = [number, number];
type Shape = Path2D | ((p: Path2D) => void);

const pathOf = (shape: Shape): Path2D => {
  if (shape instanceof Path2D) return shape;
  const p = new Path2D();
  shape(p);
  return p;
};

/** Tools for drawing one cast bronze: bodies that turn to the light, engraved lines, and the green of years under water. */
export class Cast {
  readonly dark: string;
  readonly deep: string;
  readonly mid: string;
  readonly high: string;

  constructor(readonly ctx: Ctx, readonly pal: Palette) {
    this.mid = pal.bronze!;
    this.high = pal.bronze2!;
    this.dark = mix(pal.bronze!, pal.sea4!, 0.62);
    this.deep = mix(pal.bronze!, pal.sea4!, 0.86);
    ctx.lineJoin = ctx.lineCap = "round";
  }

  /** A rounded body, lit from the upper left. `x0` to `x1` is how wide it turns; `shade` puts it further back. */
  body(shape: Shape, x0: number, x1: number, shade = 0): Path2D {
    const { ctx, pal } = this;
    const p = pathOf(shape);
    const w = x1 - x0;
    const g = ctx.createLinearGradient(x0, 0, x1, w * 0.18);
    const down = (c: string) => mix(c, this.deep, shade);
    g.addColorStop(0, down(this.dark));
    g.addColorStop(0.16, down(this.mid));
    g.addColorStop(0.34, down(mix(this.high, pal.lamp!, 0.35)));
    g.addColorStop(0.5, down(mix(this.mid, this.high, 0.4)));
    g.addColorStop(0.78, down(mix(this.mid, this.dark, 0.45)));
    g.addColorStop(1, down(this.deep));
    ctx.fillStyle = g;
    ctx.fill(p);
    ctx.save();
    ctx.clip(p);
    // Green gathers low down and on the side away from the light.
    const green = ctx.createLinearGradient(x0 + w * 0.5, -60, x1, 4);
    green.addColorStop(0, fade(pal.patina!, 0));
    green.addColorStop(1, fade(pal.patina!, 0.42));
    ctx.fillStyle = green;
    ctx.fillRect(x0 - 4, -130, w + 8, 140);
    ctx.restore();
    ctx.strokeStyle = this.deep;
    ctx.lineWidth = 1.7;
    ctx.stroke(p);
    return p;
  }

  /** An engraved line: a dark groove with its lower lip catching the light. */
  cut(shape: Shape, width = 1.3): void {
    const { ctx } = this;
    const p = pathOf(shape);
    ctx.save();
    ctx.translate(0.5, 0.9);
    ctx.strokeStyle = fade(this.high, 0.6);
    ctx.lineWidth = width * 0.8;
    ctx.stroke(p);
    ctx.restore();
    ctx.strokeStyle = this.deep;
    ctx.lineWidth = width;
    ctx.stroke(p);
  }

  bead(x: number, y: number, r: number): void {
    const { ctx } = this;
    const dot = (dx: number, dy: number, size: number, colour: string) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x + dx, y + dy, size, 0, Math.PI * 2);
      ctx.fill();
    };
    dot(0, 0, r + 0.6, this.deep);
    dot(0, 0, r, this.mid);
    dot(-r * 0.3, -r * 0.32, r * 0.48, this.high);
  }

  beads(from: Pt, to: Pt, n: number, r: number, sag = 0): void {
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0.5 : i / (n - 1);
      this.bead(from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k + Math.sin(k * Math.PI) * sag, r);
    }
  }

  /** Beadwork in a lattice, kept inside a shape. */
  lattice(inside: Path2D, [x, y, w, h]: [number, number, number, number], step: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.clip(inside);
    this.cut((p) => {
      for (let k = -h; k < w + h; k += step) {
        p.moveTo(x + k, y);
        p.lineTo(x + k + h, y + h);
        p.moveTo(x + k, y);
        p.lineTo(x + k - h, y + h);
      }
    }, 1);
    ctx.restore();
  }

  /** A calm, broad face looking straight out, centred on x. */
  face(x: number, chin: number, w: number, h: number): void {
    const { ctx } = this;
    const top = chin - h;
    this.body((p) => {
      p.moveTo(x - w * 0.5, top + h * 0.1);
      p.bezierCurveTo(x - w * 0.56, chin - h * 0.3, x - w * 0.36, chin - h * 0.04, x, chin);
      p.bezierCurveTo(x + w * 0.36, chin - h * 0.04, x + w * 0.56, chin - h * 0.3, x + w * 0.5, top + h * 0.1);
      p.quadraticCurveTo(x, top - h * 0.08, x - w * 0.5, top + h * 0.1);
    }, x - w * 0.55, x + w * 0.55);
    const eye = chin - h * 0.6;
    const thin = Math.max(0.6, w * 0.028);
    for (const s of [-1, 1]) {
      const ex = x + s * w * 0.23;
      const white = pathOf((p) => {
        p.moveTo(ex - w * 0.15, eye);
        p.quadraticCurveTo(ex, eye - h * 0.12, ex + w * 0.15, eye);
        p.quadraticCurveTo(ex, eye + h * 0.09, ex - w * 0.15, eye);
      });
      ctx.fillStyle = mix(this.high, this.pal.paper!, 0.5);
      ctx.fill(white);
      ctx.fillStyle = this.deep;
      ctx.beginPath();
      ctx.arc(ex, eye - h * 0.01, w * 0.062, 0, Math.PI * 2);
      ctx.fill();
      this.cut(white, thin);
      this.cut((p) => {
        p.moveTo(ex - w * 0.17, eye - h * 0.12);
        p.quadraticCurveTo(ex, eye - h * 0.2, ex + w * 0.17, eye - h * 0.12);
      }, thin * 0.8);
      // Three raised marks over each brow.
      if (w > 24) for (const k of [-1, 0, 1]) {
        ctx.fillStyle = this.deep;
        ctx.fillRect(ex + k * w * 0.07 - thin * 0.5, eye - h * 0.34, thin, h * 0.11);
      }
    }
    // The nose: broad, and in shadow down one side.
    ctx.fillStyle = fade(this.deep, 0.42);
    ctx.beginPath();
    ctx.moveTo(x + w * 0.02, eye - h * 0.06);
    ctx.lineTo(x + w * 0.15, chin - h * 0.33);
    ctx.quadraticCurveTo(x + w * 0.05, chin - h * 0.27, x, chin - h * 0.29);
    ctx.fill();
    this.cut((p) => {
      p.moveTo(x - w * 0.05, eye);
      p.quadraticCurveTo(x - w * 0.06, chin - h * 0.42, x - w * 0.14, chin - h * 0.34);
      p.quadraticCurveTo(x, chin - h * 0.25, x + w * 0.14, chin - h * 0.34);
    }, thin);
    const mouth = chin - h * 0.17;
    this.body((p) => {
      p.moveTo(x - w * 0.2, mouth - h * 0.035);
      p.quadraticCurveTo(x - w * 0.08, mouth - h * 0.05, x, mouth - h * 0.025);
      p.quadraticCurveTo(x + w * 0.08, mouth - h * 0.05, x + w * 0.2, mouth - h * 0.035);
      p.quadraticCurveTo(x, mouth + h * 0.15, x - w * 0.2, mouth - h * 0.035);
    }, x - w * 0.22, x + w * 0.4);
    this.cut((p) => {
      p.moveTo(x - w * 0.2, mouth - h * 0.035);
      p.quadraticCurveTo(x, mouth + h * 0.055, x + w * 0.2, mouth - h * 0.035);
    }, thin * 0.8);
  }

  /** Rings of coral beads round a neck, stacked up to the chin. */
  collar(x: number, base: number, w: number, h: number, rings: number): void {
    const each = h / rings;
    for (let i = rings - 1; i >= 0; i--) {
      const y = base - i * each;
      const wide = w * (1 - i * 0.022);
      this.body((p) => p.roundRect(x - wide / 2, y - each, wide, each + 0.6, each * 0.45), x - w / 2, x + w / 2, i % 2 ? 0.14 : 0);
      this.ctx.fillStyle = fade(this.deep, 0.5);
      for (let k = 1; k < 9; k++) this.ctx.fillRect(x - wide / 2 + (wide * k) / 9 - 0.4, y - each + 1, 0.9, each - 1.6);
    }
  }
}
