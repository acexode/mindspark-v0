/**
 * Seeded randomness for the virtual lab. Every reading the bench shows that carries "measurement noise" comes from
 * here, keyed by the attempt's seed and what is being measured, so the same seed always gives the same bench and
 * two students (or two attempts) get different numbers that cannot be copied from a book or a friend.
 *
 * Pure and deterministic: no Math.random. The server makes the seed; the client and the server derive the same values.
 */

/** 32-bit FNV-1a over the parts, so a seed and a key ("pendulum:run:3") become one well-mixed integer. */
export function hashSeed(...parts: ReadonlyArray<number | string>): number {
  let hash = 0x811c9dc5;
  const text = parts.join("|");
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Mulberry32: a small, fast generator with a full 32-bit period; plenty for bench noise. Returns values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A uniform value in [0, 1) for this seed and key. */
export function seededUniform(seed: number, key: string): number {
  return mulberry32(hashSeed(seed, key))();
}

/**
 * Gaussian noise with standard deviation `sd` for this seed and key (Box–Muller), clipped to ±2.5 sd so a reading
 * is never wildly off: a real student's stopwatch or meter error has a limit too.
 */
export function seededNoise(seed: number, key: string, sd: number): number {
  if (sd <= 0) return 0;
  const next = mulberry32(hashSeed(seed, key));
  const u1 = Math.max(next(), 1e-12);
  const u2 = next();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return Math.max(-2.5, Math.min(2.5, z)) * sd;
}

/** Rounds to a number of decimal places, avoiding 0.1 + 0.2 style tails. */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Rounds to the nearest multiple of `step` (a meter's smallest division), keeping the step's own decimals. */
export function roundToStep(value: number, step: number): number {
  return roundTo(Math.round(value / step) * step, decimalsOf(step));
}

/** Decimal places a step is written with: 0.05 has 2, 0.1 has 1, 1 has 0. */
export function decimalsOf(step: number): number {
  return (String(step).split(".")[1] ?? "").length;
}

/** The largest seed value; seeds are positive 31-bit integers so they survive JSON and any database column. */
export const MAX_SEED = 2 ** 31 - 1;

export function isSeed(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= MAX_SEED;
}
