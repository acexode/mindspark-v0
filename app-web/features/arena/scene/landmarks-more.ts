import { acacia, block, house, palm } from "./buildings";
import { Builder, fade, glow, type Ctx } from "./builder";

/** Landmarks built of mud, timber and steel: Kano's gate, Benin's palace walls, the Port Harcourt cranes, Calabar's waterfront. */

function gateWall(b: Builder, from: number, to: number, h: number): void {
  const { u, gy, pal } = b;
  const n = Math.max(1, Math.round((to - from) / (u * 1.1)));
  const step = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const x = from + step * i;
    b.add(x, gy - h - u * 0.3, step, h + u * 0.3,
      (ctx) => {
        ctx.fillStyle = pal.near;
        ctx.fillRect(x - 0.5, gy - h, step + 1, h + 1);
        for (let k = 0; k < 3; k++) horn(ctx, x + (step * (k + 0.5)) / 3, gy - h, u * 0.13, u * 0.28);
      },
      (ctx) => {
        const g = ctx.createLinearGradient(0, gy, 0, gy - h);
        g.addColorStop(0, fade(pal.lamp, 0.9));
        g.addColorStop(1, fade(pal.lamp, 0.12));
        ctx.fillStyle = g;
        ctx.fillRect(x, gy - h, step, h);
        glow(ctx, x + step / 2, gy - h * 0.55, u * 0.3, pal.light, 0.85);
      });
  }
}

/** A pinnacle of the kind that tops Hausa walls. */
function horn(ctx: Ctx, x: number, y: number, half: number, tall: number): void {
  ctx.beginPath();
  ctx.moveTo(x - half, y + 1);
  ctx.quadraticCurveTo(x - half * 0.5, y - tall * 0.85, x, y - tall);
  ctx.quadraticCurveTo(x + half * 0.5, y - tall * 0.85, x + half, y + 1);
  ctx.fill();
}

/** Kano: a gate in the old earth wall. */
export function cityGate(b: Builder): void {
  const { u, gy, pal } = b;
  const cx = b.w * 0.5;
  gateWall(b, cx - u * 4.8, cx - u * 1.3, u * 0.95);
  gateWall(b, cx + u * 1.3, cx + u * 4.8, u * 0.95);
  const h = u * 2.3;
  b.add(cx - u * 1.4, gy - h - u * 0.75, u * 2.8, h + u * 0.75,
    (ctx) => {
      ctx.fillStyle = pal.near;
      ctx.beginPath();
      ctx.moveTo(cx - u * 1.4, gy + 1);
      ctx.lineTo(cx - u * 1.24, gy - h);
      ctx.lineTo(cx + u * 1.24, gy - h);
      ctx.lineTo(cx + u * 1.4, gy + 1);
      ctx.fill();
      for (const at of [-1.06, -0.36, 0.36, 1.06]) horn(ctx, cx + at * u, gy - h, u * 0.18, u * (Math.abs(at) > 1 ? 0.72 : 0.42));
    },
    (ctx) => {
      const g = ctx.createLinearGradient(0, gy, 0, gy - h);
      g.addColorStop(0, fade(pal.lamp, 1));
      g.addColorStop(1, fade(pal.lamp, 0.25));
      ctx.fillStyle = g;
      ctx.fillRect(cx - u * 1.24, gy - h, u * 2.48, h);
      // Relief patterns pressed into the plaster.
      ctx.strokeStyle = fade(pal.light2, 0.7);
      ctx.lineWidth = Math.max(1.2, u * 0.035);
      for (const s of [-0.87, 0.87]) {
        for (const y of [0.8, 1.45]) {
          ctx.beginPath();
          for (let k = 0; k <= 4; k++) ctx.lineTo(cx + s * u + Math.cos((Math.PI / 2) * k) * u * 0.22, gy - y * u + Math.sin((Math.PI / 2) * k) * u * 0.26);
          ctx.stroke();
        }
      }
      ctx.fillStyle = fade(pal.near, 0.92);
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.5, gy + 1);
      ctx.lineTo(cx - u * 0.5, gy - u * 0.85);
      ctx.quadraticCurveTo(cx - u * 0.45, gy - u * 1.4, cx, gy - u * 1.55);
      ctx.quadraticCurveTo(cx + u * 0.45, gy - u * 1.4, cx + u * 0.5, gy - u * 0.85);
      ctx.lineTo(cx + u * 0.5, gy + 1);
      ctx.fill();
      glow(ctx, cx, gy - u * 0.5, u * 0.8, pal.light, 0.7);
    }, 9);
}

/** Benin City: long ribbed walls and a tall pitched turret with a bird on it. */
export function palaceWalls(b: Builder): void {
  const { u, gy, pal } = b;
  const cx = b.w * 0.5;
  const h = u * 1.0;
  for (let i = 0; i < 8; i++) {
    const x = cx - u * 4.4 + i * u * 1.1;
    b.add(x, gy - h - u * 0.3, u * 1.1, h + u * 0.3,
      (ctx) => {
        ctx.fillStyle = pal.near;
        ctx.fillRect(x - 0.5, gy - h, u * 1.1 + 1, h + 1);
        ctx.beginPath();
        ctx.moveTo(x - u * 0.06, gy - h + 1);
        ctx.lineTo(x + u * 0.2, gy - h - u * 0.28);
        ctx.lineTo(x + u * 0.9, gy - h - u * 0.28);
        ctx.lineTo(x + u * 1.16, gy - h + 1);
        ctx.fill();
      },
      (ctx) => {
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = fade(k % 2 ? pal.lamp : pal.light, 0.62 - k * 0.07);
          ctx.fillRect(x, gy - u * 0.12 - k * u * 0.155, u * 1.1, u * 0.075);
        }
        glow(ctx, x + u * 0.55, gy - u * 0.1, u * 0.5, pal.lamp, 0.55);
      });
  }
  const top = gy - u * 3.4;
  const turret = (ctx: Ctx) => {
    ctx.beginPath();
    ctx.moveTo(cx - u * 0.8, gy + 1);
    ctx.lineTo(cx - u * 0.6, gy - u * 1.6);
    ctx.lineTo(cx - u * 0.72, gy - u * 1.6);
    ctx.lineTo(cx, top);
    ctx.lineTo(cx + u * 0.72, gy - u * 1.6);
    ctx.lineTo(cx + u * 0.6, gy - u * 1.6);
    ctx.lineTo(cx + u * 0.8, gy + 1);
    ctx.fill();
  };
  b.add(cx - u * 0.8, top - u * 0.4, u * 1.6, u * 3.8,
    (ctx) => {
      ctx.fillStyle = pal.near;
      turret(ctx);
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.34, top - u * 0.18);
      ctx.quadraticCurveTo(cx, top - u * 0.36, cx + u * 0.34, top - u * 0.18);
      ctx.lineTo(cx, top + u * 0.1);
      ctx.fill();
    },
    (ctx) => {
      const g = ctx.createLinearGradient(0, gy, 0, top);
      g.addColorStop(0, fade(pal.lamp, 0.95));
      g.addColorStop(1, fade(pal.light, 0.4));
      ctx.fillStyle = g;
      turret(ctx);
      ctx.fillStyle = fade(pal.near, 0.85);
      ctx.fillRect(cx - u * 0.2, gy - u * 0.75, u * 0.4, u * 0.76);
      glow(ctx, cx, top, u * 0.35, pal.light2, 0.8);
    }, 5);
}

function crane(b: Builder, x: number, s: number): void {
  const { u, gy, pal } = b;
  const h = u * 2.7 * s;
  const arm = gy - h * 0.72;
  const lines: Array<[number, number, number, number]> = [
    [-0.5, gy, -0.35, arm], [0.5, gy, 0.35, arm], [-1.25, arm, 0.95, arm], [0.1, arm, 0.1, gy - h],
    [0.1, gy - h, -1.2, arm], [0.1, gy - h, 0.9, arm], [-0.44, gy - h * 0.34, 0.44, gy - h * 0.34],
  ];
  const frame = (ctx: Ctx) => {
    ctx.beginPath();
    for (const [ax, ay, bx, by] of lines) {
      ctx.moveTo(x + ax * u * s, ay);
      ctx.lineTo(x + bx * u * s, by);
    }
    ctx.stroke();
  };
  b.add(x - u * 1.3 * s, gy - h - 4, u * 2.3 * s, h + 4,
    (ctx) => {
      ctx.strokeStyle = pal.near;
      ctx.lineWidth = Math.max(2.5, u * 0.085);
      frame(ctx);
    },
    (ctx) => {
      ctx.strokeStyle = fade(pal.lamp, 0.75);
      ctx.lineWidth = Math.max(1.4, u * 0.04);
      frame(ctx);
      for (const [dx, dy] of [[0.1, 1], [-1.2, 0.72], [0.9, 0.72], [-0.35, 0.72], [0.35, 0.72]] as const) {
        glow(ctx, x + dx * u * s, gy - h * dy, u * 0.24, dy === 1 ? pal.eye : pal.light2, 1);
      }
    }, 7);
}

/** Port Harcourt: gantry cranes, a ship at the quay and a gas flare. */
export function port(b: Builder): void {
  const { u, gy, pal } = b;
  const cx = b.w * 0.5;
  for (const [at, s] of [[-2.7, 0.9], [-0.7, 1.12], [1.2, 1]] as const) crane(b, cx + at * u, s);
  const sx = cx + u * 2.5;
  b.add(sx - u * 0.2, gy - u * 1.2, u * 2.6, u * 1.2,
    (ctx) => {
      ctx.fillStyle = pal.near;
      ctx.beginPath();
      ctx.moveTo(sx - u * 0.2, gy - u * 0.42);
      ctx.lineTo(sx + u * 2.4, gy - u * 0.5);
      ctx.lineTo(sx + u * 2.1, gy + 1);
      ctx.lineTo(sx, gy + 1);
      ctx.fill();
      ctx.fillRect(sx + u * 1.5, gy - u * 1.15, u * 0.55, u * 0.7);
      ctx.fillRect(sx + u * 0.1, gy - u * 0.72, u * 1.2, u * 0.3);
    },
    (ctx) => {
      for (let i = 0; i < 8; i++) glow(ctx, sx + u * (0.1 + i * 0.28), gy - u * 0.42, u * 0.12, pal.light, 1);
      ctx.fillStyle = fade(pal.light2, 0.95);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) ctx.fillRect(sx + u * (1.56 + c * 0.12), gy - u * (1.05 - r * 0.18), u * 0.07, u * 0.08);
    });
  const fx = cx - u * 4.3;
  b.add(fx - u * 0.4, gy - u * 3.4, u * 0.8, u * 3.4,
    (ctx) => {
      ctx.fillStyle = pal.near;
      ctx.fillRect(fx - u * 0.05, gy - u * 2.6, u * 0.1, u * 2.6);
    },
    (ctx) => {
      glow(ctx, fx, gy - u * 2.8, u * 0.62, pal.lamp, 1);
      glow(ctx, fx + u * 0.05, gy - u * 2.95, u * 0.26, pal.light2, 1);
    });
}

/** Calabar: old trading houses with verandas along the water, under palms. */
export function marina(b: Builder): void {
  const { u, gy, pal } = b;
  const cx = b.w * 0.5;
  for (const [at, w, h] of [[-3.6, 1.7, 1], [-1.5, 2.6, 1.5], [1.6, 1.9, 1.15]] as const) {
    const x = cx + at * u;
    house(b, x, w * u, h * u, pal.near);
    b.add(x, gy - h * u, w * u, h * u, () => undefined, (ctx) => {
      ctx.fillStyle = fade(pal.light, 0.85);
      ctx.fillRect(x, gy - h * u * 0.5, w * u, 1.8);
      const n = Math.round(w * 3);
      for (let i = 0; i <= n; i++) {
        const px = x + (w * u * i) / n;
        ctx.fillStyle = fade(pal.lamp, 0.7);
        ctx.fillRect(px - 1, gy - h * u, 2, h * u);
        glow(ctx, px, gy - h * u * 0.52, u * 0.14, pal.light2, 0.9);
      }
    });
  }
  for (const [at, h] of [[-4.6, 2.2], [-1.75, 2.9], [1.3, 2.5], [4.2, 2.7], [4.75, 2]] as const) palm(b.base, cx + at * u, gy, h * u, pal.near, at > 0 ? -0.14 : 0.14);
}

/** Maiduguri: a wide plain, a spreading tree and low earth houses. */
export function plain(b: Builder): void {
  const { u, gy, pal } = b;
  const cx = b.w * 0.5;
  for (let i = 0; i < 8; i++) block(b, cx + (i - 4.2) * u * 1.15, u * (0.7 + b.rng() * 0.3), u * (0.45 + b.rng() * 0.4), pal.near, { win: u * 0.09, share: 0.6 });
  acacia(b.base, cx + u * 0.3, gy, u * 2.7, pal.near);
  acacia(b.base, cx - u * 4.3, gy, u * 1.7, pal.near);
  acacia(b.base, cx + u * 4.4, gy, u * 1.4, pal.near);
}
