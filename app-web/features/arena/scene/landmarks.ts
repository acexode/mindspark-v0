import { block } from "./buildings";
import { Builder, fade, glow, type Ctx } from "./builder";

/** The thing you know each city by, drawn at the middle of the scene where the light and the dark meet. */

/** Lagos: the cable-stayed link bridge with its single tall pylon. */
export function cableBridge(b: Builder): void {
  const { u, gy, pal } = b;
  const cx = b.w * 0.5;
  const [x0, x1] = [cx - u * 4.1, cx + u * 4.1];
  const deck = gy - u * 0.42;
  const top = gy - u * 3.9;
  const cables = (ctx: Ctx, colour: string, width: number) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 1; i <= 11; i++) {
      const y = top + u * 0.14 * i;
      for (const side of [-1, 1]) {
        ctx.moveTo(cx, y);
        ctx.lineTo(cx + side * (u * 0.35 * (12 - i) + u * 0.12), deck);
      }
    }
    ctx.stroke();
  };
  const pylon = (ctx: Ctx) => {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.34, gy + 2);
    ctx.lineTo(cx - u * 0.07, top + u * 1.3);
    ctx.lineTo(cx - u * 0.05, top);
    ctx.lineTo(cx + u * 0.05, top);
    ctx.lineTo(cx + u * 0.07, top + u * 1.3);
    ctx.lineTo(cx + u * 0.34, gy + 2);
    ctx.lineTo(cx + u * 0.18, gy + 2);
    ctx.lineTo(cx, top + u * 1.75);
    ctx.lineTo(cx - u * 0.18, gy + 2);
    ctx.fill();
  };
  b.add(x0, top, x1 - x0, gy - top,
    (ctx) => {
      cables(ctx, pal.far, 1.2);
      ctx.fillStyle = pal.near;
      ctx.fillRect(x0, deck, x1 - x0, u * 0.11);
      for (let x = x0 + u * 0.4; x < x1; x += u * 0.9) if (Math.abs(x - cx) > u * 0.4) ctx.fillRect(x, deck, u * 0.09, gy - deck + 2);
      pylon(ctx);
    },
    (ctx) => {
      cables(ctx, fade(pal.light, 0.85), 1.3);
      const g = ctx.createLinearGradient(0, gy, 0, top);
      g.addColorStop(0, fade(pal.lamp, 0.9));
      g.addColorStop(1, fade(pal.light2, 0.95));
      ctx.fillStyle = g;
      pylon(ctx);
      ctx.fillStyle = fade(pal.light, 0.8);
      ctx.fillRect(x0, deck - 1, x1 - x0, 2);
      for (let x = x0; x <= x1; x += u * 0.3) glow(ctx, x, deck - 2, u * 0.15, pal.light, 0.95);
      glow(ctx, cx, top, u * 0.3, pal.eye, 0.9);
    }, 21);
}

/** Onitsha, Makurdi, Kaduna, Yola: a long steel truss across the river. */
export function trussBridge(b: Builder, bays = 6, rise = 0.95): void {
  const { u, gy, pal } = b;
  const x0 = b.w * 0.5 - u * 4.6;
  const span = (u * 9.2) / bays;
  const deck = gy - u * 0.45;
  const truss = (ctx: Ctx) => {
    ctx.beginPath();
    for (let i = 0; i < bays; i++) {
      const a = x0 + span * i;
      const peak = deck - u * rise;
      ctx.moveTo(a, deck);
      ctx.lineTo(a + span * 0.2, peak + u * 0.18);
      ctx.lineTo(a + span * 0.5, peak);
      ctx.lineTo(a + span * 0.8, peak + u * 0.18);
      ctx.lineTo(a + span, deck);
      for (let k = 1; k < 5; k++) {
        const t = k / 5;
        const y = peak + (Math.abs(t - 0.5) > 0.25 ? u * 0.18 : u * 0.07);
        ctx.moveTo(a + span * t, deck);
        ctx.lineTo(a + span * t, y);
        ctx.lineTo(a + span * (t + (t < 0.5 ? 0.2 : -0.2)), deck);
      }
    }
    ctx.stroke();
  };
  b.add(x0, deck - u * rise, span * bays, gy - deck + u * rise,
    (ctx) => {
      ctx.fillStyle = pal.near;
      ctx.strokeStyle = pal.near;
      ctx.lineWidth = Math.max(2, u * 0.045);
      truss(ctx);
      ctx.fillRect(0, deck, b.w, u * 0.1);
      for (let i = 0; i <= bays; i++) ctx.fillRect(x0 + span * i - u * 0.09, deck, u * 0.18, gy - deck + 2);
    },
    (ctx) => {
      ctx.strokeStyle = fade(pal.light, 0.78);
      ctx.lineWidth = Math.max(1.4, u * 0.028);
      truss(ctx);
      for (let x = x0; x <= x0 + span * bays; x += u * 0.32) glow(ctx, x, deck, u * 0.17, pal.light, 0.9);
    }, 24);
}

/** Rock shapes, lit from below as if by floodlights. `points` are in units from the centre foot. */
export function rock(b: Builder, cx: number, points: Array<[number, number]>, streaks = 0): void {
  const { u, gy, pal } = b;
  const xs = points.map((p) => cx + p[0] * u);
  const x = Math.min(...xs);
  const w = Math.max(...xs) - x;
  const top = gy - Math.max(...points.map((p) => p[1])) * u * 1.06;
  const path = (ctx: Ctx) => {
    ctx.beginPath();
    ctx.moveTo(xs[0]!, gy + 2);
    const at = (i: number): [number, number] => [xs[i]!, gy - points[i]![1] * u];
    for (let i = 0; i < points.length - 1; i++) {
      const [ax, ay] = at(i);
      const [bx, by] = at(i + 1);
      ctx.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2);
    }
    ctx.lineTo(...at(points.length - 1));
    ctx.lineTo(xs[xs.length - 1]!, gy + 2);
    ctx.closePath();
  };
  const seams = Array.from({ length: streaks }, () => [b.rng(), 0.25 + b.rng() * 0.55, (b.rng() - 0.5) * 0.1] as const);
  b.add(x, top, w, gy - top,
    (ctx) => {
      ctx.fillStyle = pal.rock;
      path(ctx);
      ctx.fill();
    },
    (ctx) => {
      ctx.save();
      path(ctx);
      ctx.clip();
      const g = ctx.createLinearGradient(0, gy, 0, top);
      g.addColorStop(0, fade(pal.lamp, 0.95));
      g.addColorStop(0.45, fade(pal.lamp, 0.5));
      g.addColorStop(1, fade(pal.sky4, 0.4));
      ctx.fillStyle = g;
      ctx.fillRect(x, top, w, gy - top + 2);
      ctx.strokeStyle = fade(pal.near, 0.34);
      for (const [at, len, lean] of seams) {
        ctx.lineWidth = u * (0.03 + len * 0.07);
        ctx.beginPath();
        ctx.moveTo(x + w * at, top);
        ctx.lineTo(x + w * (at + lean), top + (gy - top) * (0.35 + len));
        ctx.stroke();
      }
      ctx.restore();
    }, Math.max(4, Math.round(w / u) * 3));
}

/** Ibadan: Cocoa House, a tall slab over a low city. */
export function cocoaHouse(b: Builder): void {
  const { u, pal } = b;
  const cx = b.w * 0.5;
  block(b, cx - u * 0.95, u * 1.9, u * 0.75, pal.near, { win: u * 0.075, share: 0.9 });
  block(b, cx - u * 0.52, u * 1.04, u * 3.7, pal.near, { win: u * 0.078, share: 0.93, top: "step" });
  b.add(cx - u * 0.2, b.gy - u * 4.5, u * 0.4, u * 0.8,
    (ctx) => {
      ctx.fillStyle = pal.near;
      ctx.fillRect(cx - 1.5, b.gy - u * 4.4, 3, u * 0.72);
    },
    (ctx) => glow(ctx, cx, b.gy - u * 4.38, u * 0.26, pal.eye, 1));
}

/** Ilorin and Sokoto: a great dome between minarets. */
export function mosque(b: Builder, minarets: number[], dome = 1): void {
  const { u, gy, pal } = b;
  const cx = b.w * 0.5;
  for (const at of minarets) {
    const x = cx + at * u;
    const h = u * (3.3 - Math.abs(at) * 0.18);
    b.add(x - u * 0.16, gy - h, u * 0.32, h,
      (ctx) => {
        ctx.fillStyle = pal.near;
        ctx.fillRect(x - u * 0.09, gy - h * 0.86, u * 0.18, h * 0.87);
        ctx.fillRect(x - u * 0.15, gy - h * 0.7, u * 0.3, u * 0.09);
        ctx.beginPath();
        ctx.moveTo(x - u * 0.12, gy - h * 0.86);
        ctx.quadraticCurveTo(x - u * 0.1, gy - h * 0.94, x, gy - h);
        ctx.quadraticCurveTo(x + u * 0.1, gy - h * 0.94, x + u * 0.12, gy - h * 0.86);
        ctx.fill();
      },
      (ctx) => {
        const g = ctx.createLinearGradient(0, gy, 0, gy - h);
        g.addColorStop(0, fade(pal.lamp, 0.85));
        g.addColorStop(1, fade(pal.light, 0.5));
        ctx.fillStyle = g;
        ctx.fillRect(x - u * 0.09, gy - h * 0.86, u * 0.18, h * 0.86);
        glow(ctx, x, gy - h * 0.7, u * 0.3, pal.light2, 0.9);
        glow(ctx, x, gy - h, u * 0.14, pal.light2, 1);
      });
  }
  const r = u * 0.95 * dome;
  const hall = u * 0.95;
  const shape = (ctx: Ctx) => {
    ctx.beginPath();
    ctx.rect(cx - u * 1.7, gy - hall, u * 3.4, hall + 1);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx + r, gy - hall);
    ctx.bezierCurveTo(cx + r * 1.15, gy - hall - r * 0.85, cx + r * 0.32, gy - hall - r * 1.2, cx, gy - hall - r * 1.5);
    ctx.bezierCurveTo(cx - r * 0.32, gy - hall - r * 1.2, cx - r * 1.15, gy - hall - r * 0.85, cx - r, gy - hall);
    ctx.fill();
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(cx + s * u * 1.3, gy - hall, u * 0.32, 0, Math.PI, true);
      ctx.fill();
    }
  };
  b.add(cx - u * 1.7, gy - hall - r * 1.55, u * 3.4, hall + r * 1.55,
    (ctx) => {
      ctx.fillStyle = pal.near;
      shape(ctx);
    },
    (ctx) => {
      const g = ctx.createLinearGradient(0, gy, 0, gy - hall - r * 1.5);
      g.addColorStop(0, fade(pal.lamp, 0.85));
      g.addColorStop(0.45, fade(pal.light, 0.7));
      g.addColorStop(1, fade(pal.light2, 0.8));
      ctx.fillStyle = g;
      shape(ctx);
      ctx.fillStyle = fade(pal.near, 0.75);
      for (let i = -4; i <= 4; i++) {
        const x = cx + i * u * 0.36;
        ctx.beginPath();
        ctx.arc(x, gy - hall * 0.5, u * 0.11, Math.PI, 0);
        ctx.rect(x - u * 0.11, gy - hall * 0.5, u * 0.22, hall * 0.5);
        ctx.fill();
      }
      glow(ctx, cx, gy - hall - r * 1.5, u * 0.22, pal.light2, 1);
    }, 11);
}
