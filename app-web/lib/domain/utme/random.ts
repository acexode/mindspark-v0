/** Small seeded generator so a paper or a day's set is reproducible in tests and stable across reloads. */
export type Rng = () => number;

export function seededRng(seed: string): Rng {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Splits `total` across keys in proportion to weights, rounding so the parts still add up to `total`. */
export function apportion(weights: Record<string, number>, total: number): Record<string, number> {
  const keys = Object.keys(weights).filter((k) => weights[k] > 0);
  const sum = keys.reduce((n, k) => n + weights[k], 0);
  const out: Record<string, number> = {};
  if (sum === 0 || total <= 0) return out;
  const exact = keys.map((k) => ({ k, v: (weights[k] / sum) * total }));
  let given = 0;
  for (const { k, v } of exact) {
    out[k] = Math.floor(v);
    given += out[k];
  }
  exact
    .sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)) || weights[b.k] - weights[a.k])
    .slice(0, total - given)
    .forEach(({ k }) => (out[k] += 1));
  return out;
}
