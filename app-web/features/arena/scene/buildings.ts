import { Builder, fade, glow, type Ctx } from "./builder";

/** The ordinary fabric of a city: blocks of flats, bungalows, trees, hills and street lamps. */

function windows(b: Builder, ctx: Ctx, x: number, y: number, w: number, h: number, size: number, share: number): void {
  const gap = size * 1.55;
  const cols = Math.max(1, Math.floor((w - size * 1.4) / gap));
  const rows = Math.max(1, Math.floor((h - size * 1.6) / (gap * 1.15)));
  const ox = x + (w - (cols - 1) * gap - size) / 2;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (b.rng() > share) continue;
      const warm = b.rng();
      ctx.fillStyle = fade(warm > 0.82 ? b.pal.light2 : warm < 0.2 ? b.pal.lamp : b.pal.light, 0.55 + b.rng() * 0.45);
      ctx.fillRect(ox + c * gap, y + size * 1.1 + r * gap * 1.15, size, size * 1.05);
    }
  }
}

export interface BlockOptions {
  win?: number;
  share?: number;
  top?: "flat" | "tank" | "step" | "mast";
}

export function block(b: Builder, x: number, w: number, h: number, colour: string, opts: BlockOptions = {}): void {
  const y = b.gy - h;
  const win = opts.win ?? Math.max(2, w / 11);
  const top = opts.top ?? "flat";
  const head = top === "flat" ? 0 : h * (top === "mast" ? 0.3 : 0.12) + 4;
  b.add(
    x,
    y - head,
    w,
    h + head,
    (ctx) => {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h + 1);
      if (top === "step") ctx.fillRect(x + w * 0.2, y - h * 0.08, w * 0.6, h * 0.09);
      if (top === "tank") {
        ctx.fillRect(x + w * 0.58, y - 9, w * 0.24, 6);
        ctx.fillRect(x + w * 0.61, y - 4, 1.5, 5);
        ctx.fillRect(x + w * 0.77, y - 4, 1.5, 5);
      }
      if (top === "mast") ctx.fillRect(x + w / 2 - 1, y - h * 0.28, 2, h * 0.29);
    },
    (ctx) => {
      windows(b, ctx, x, y, w, h, win, opts.share ?? 0.62);
      const g = ctx.createLinearGradient(0, b.gy, 0, b.gy - Math.min(h, 60));
      g.addColorStop(0, fade(b.pal.lamp, 0.34));
      g.addColorStop(1, fade(b.pal.lamp, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
      if (top === "mast") glow(ctx, x + w / 2, y - h * 0.28, 9, b.pal.eye, 0.95);
    },
  );
}

/** A pitched-roof house with lit windows, the shape most Nigerian streets are made of. */
export function house(b: Builder, x: number, w: number, h: number, colour: string): void {
  const y = b.gy - h;
  const roof = h * 0.55;
  b.add(
    x - w * 0.08,
    y - roof,
    w * 1.16,
    h + roof,
    (ctx) => {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h + 1);
      ctx.beginPath();
      ctx.moveTo(x - w * 0.08, y);
      ctx.lineTo(x + w * 0.24, y - roof);
      ctx.lineTo(x + w * 0.76, y - roof);
      ctx.lineTo(x + w * 1.08, y);
      ctx.fill();
    },
    (ctx) => {
      const s = Math.max(2.2, w * 0.13);
      for (const at of [0.14, 0.46, 0.76]) {
        if (b.rng() < 0.22) continue;
        ctx.fillStyle = fade(b.rng() > 0.5 ? b.pal.light : b.pal.lamp, 0.95);
        ctx.fillRect(x + w * at, y + h * 0.28, s, s * 1.15);
      }
      glow(ctx, x + w / 2, y + h, w * 0.55, b.pal.lamp, 0.28);
    },
  );
}

export interface RowOptions {
  /** Typical height, in scene units. */
  size: number;
  vary: number;
  width: number;
  share?: number;
  /** Shorter buildings around one point, to leave room for a landmark. */
  dip?: { at: number; spread: number; to: number };
  /** Mostly houses rather than blocks. */
  low?: boolean;
  from?: number;
  to?: number;
}

/** A row of buildings across the width. */
export function row(b: Builder, colour: string, opts: RowOptions): void {
  const u = b.u;
  let x = b.w * (opts.from ?? 0) - u * 0.2;
  const end = b.w * (opts.to ?? 1);
  while (x < end) {
    const w = u * opts.width * (0.7 + b.rng() * 0.7);
    let h = u * (opts.size + (b.rng() - 0.35) * opts.vary);
    if (opts.dip) {
      const d = Math.abs((x + w / 2) / b.w - opts.dip.at) / opts.dip.spread;
      if (d < 1) h *= opts.dip.to + (1 - opts.dip.to) * d * d;
    }
    h = Math.max(u * 0.22, h);
    if (opts.low && b.rng() < 0.72) house(b, x, w, h * 0.7, colour);
    else {
      const r = b.rng();
      block(b, x, w, h, colour, { win: Math.max(1.8, u * 0.055), share: opts.share, top: r > 0.86 && h > u * 1.4 ? "mast" : r > 0.62 ? "tank" : r > 0.42 ? "step" : "flat" });
    }
    x += w * (0.96 + b.rng() * 0.22);
  }
}

/** A long hill behind the town; `lights` scatters homes up its side. */
export function hill(b: Builder, cx: number, width: number, height: number, colour: string, lights = 0): void {
  const x = b.w * cx - (b.u * width) / 2;
  const w = b.u * width;
  const h = b.u * height;
  const shape = (ctx: Ctx) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(x, b.gy + 1);
    ctx.bezierCurveTo(x + w * 0.2, b.gy - h * 0.5, x + w * 0.3, b.gy - h, x + w * 0.48, b.gy - h);
    ctx.bezierCurveTo(x + w * 0.66, b.gy - h, x + w * 0.74, b.gy - h * 0.42, x + w, b.gy + 1);
    ctx.fill();
  };
  // The whole hill hides what is behind it; its lights then come on slice by slice.
  b.add(x, b.gy - h, w, h, shape, () => undefined);
  const parts = 8;
  for (let i = 0; i < parts && lights > 0; i++) {
    b.add(x + (w * i) / parts, b.gy - h, w / parts, h, () => undefined, (ctx) => {
      for (let n = 0; n < lights / parts; n++) {
        const t = (i + b.rng()) / parts;
        const top = Math.sin(Math.PI * t) ** 1.6 * h;
        ctx.fillStyle = fade(b.rng() > 0.3 ? b.pal.light : b.pal.light2, 0.5 + b.rng() * 0.5);
        const s = 1.2 + b.rng() * 1.6;
        ctx.fillRect(x + w * t, b.gy - b.rng() * top * 0.82, s, s);
      }
    });
  }
}

export function palm(ctx: Ctx, x: number, y: number, h: number, colour: string, lean = 0.12): void {
  ctx.strokeStyle = colour;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(1.5, h * 0.045);
  const tx = x + h * lean;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + h * lean * 0.2, y - h * 0.6, tx, y - h);
  ctx.stroke();
  ctx.lineWidth = Math.max(1.2, h * 0.032);
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.02 + (i / 8) * 0.96);
    const r = h * 0.42;
    ctx.beginPath();
    ctx.moveTo(tx, y - h);
    ctx.quadraticCurveTo(tx + Math.cos(a) * r * 0.7, y - h + Math.sin(a) * r * 0.75, tx + Math.cos(a) * r, y - h + Math.sin(a) * r * 0.35 + r * 0.34);
    ctx.stroke();
  }
}

export function acacia(ctx: Ctx, x: number, y: number, h: number, colour: string): void {
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = Math.max(1.5, h * 0.05);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + h * 0.04, y - h * 0.55);
  ctx.lineTo(x - h * 0.3, y - h * 0.86);
  ctx.moveTo(x + h * 0.04, y - h * 0.55);
  ctx.lineTo(x + h * 0.32, y - h * 0.84);
  ctx.stroke();
  for (const [dx, dy, rx] of [[0, 0.9, 0.58], [-0.24, 0.86, 0.36], [0.28, 0.85, 0.34]] as const) {
    ctx.beginPath();
    ctx.ellipse(x + h * dx, y - h * dy, h * rx, h * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Street lamps along the ground line, each with its pool of light. */
export function lamps(b: Builder, every = 0.75): void {
  const h = b.u * 0.42;
  for (let x = b.u * 0.4; x < b.w; x += b.u * every) {
    b.add(
      x - h * 0.3,
      b.gy - h,
      h * 0.8,
      h,
      (ctx) => {
        ctx.fillStyle = b.pal.near;
        ctx.fillRect(x, b.gy - h, 1.4, h);
        ctx.fillRect(x, b.gy - h, h * 0.24, 1.4);
      },
      (ctx) => glow(ctx, x + h * 0.24, b.gy - h + 1, h * 0.62, b.pal.lamp, 1),
    );
  }
}
