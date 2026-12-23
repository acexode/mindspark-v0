/**
 * Exact values: sums of r·√n·πᵏ with r a fraction, n a square-free whole number and k whole. Enough for school and
 * first-year answers (7/12, 2√3, √3/2, 2π/3, 2 − √3); anything else has no exact value here and stays a decimal.
 */
export interface Frac {
  n: bigint;
  d: bigint;
}
export interface Term {
  r: Frac;
  root: bigint;
  pi: number;
}
/** Terms with different `root` or `pi`, none of them zero. An empty list is 0. */
export type Exact = Term[];

const ZERO = BigInt(0);
const ONE = BigInt(1);
/** Past this many digits an exact value helps nobody, and arithmetic on it would crawl. */
const MAX_DIGITS = 40;
const MAX_TERMS = 4;

const abs = (a: bigint) => (a < ZERO ? -a : a);
function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return abs(a);
}

export function frac(n: bigint, d: bigint = ONE): Frac {
  const g = gcd(n, d) || ONE;
  return d < ZERO ? { n: -n / g, d: -d / g } : { n: n / g, d: d / g };
}
const fadd = (a: Frac, b: Frac) => frac(a.n * b.d + b.n * a.d, a.d * b.d);
const fmul = (a: Frac, b: Frac) => frac(a.n * b.n, a.d * b.d);

/** Tidied, or null when it has grown past what is worth showing. */
function tidy(terms: Term[]): Exact | null {
  const out: Term[] = [];
  for (const t of terms) {
    const same = out.find((o) => o.root === t.root && o.pi === t.pi);
    if (same) same.r = fadd(same.r, t.r);
    else out.push({ ...t });
  }
  const kept = out.filter((t) => t.r.n !== ZERO);
  if (kept.length > MAX_TERMS || kept.some((t) => abs(t.r.n).toString().length > MAX_DIGITS || t.r.d.toString().length > MAX_DIGITS)) return null;
  return kept;
}

export const whole = (n: number | bigint): Exact => tidy([{ r: frac(BigInt(n)), root: ONE, pi: 0 }]) ?? [];
export const ratio = (n: number, d: number): Exact => [{ r: frac(BigInt(n), BigInt(d)), root: ONE, pi: 0 }];
export const PI: Exact = [{ r: frac(ONE), root: ONE, pi: 1 }];

/** "12.50" → 25/2. */
export function fromDecimal(text: string): Exact | null {
  const [int = "0", dec = ""] = text.split(".");
  if (int.length + dec.length > MAX_DIGITS) return null;
  return tidy([{ r: frac(BigInt(`${int || "0"}${dec}`), BigInt(10) ** BigInt(dec.length)), root: ONE, pi: 0 }]);
}

export const add = (a: Exact, b: Exact) => tidy([...a, ...b]);
export const neg = (a: Exact): Exact => a.map((t) => ({ ...t, r: { n: -t.r.n, d: t.r.d } }));

/** n = out² · in, with `in` square-free. Null when n is too big to break up quickly. */
function splitSquare(n: bigint): { out: bigint; in: bigint } | null {
  if (n > BigInt(1e12)) return null;
  let left = Number(n);
  let out = 1;
  for (let p = 2; p * p <= left; p += 1) {
    while (left % (p * p) === 0) {
      left /= p * p;
      out *= p;
    }
  }
  return { out: BigInt(out), in: BigInt(left) };
}

export function mul(a: Exact, b: Exact): Exact | null {
  const out: Term[] = [];
  for (const x of a)
    for (const y of b) {
      const s = splitSquare(x.root * y.root);
      if (!s) return null;
      out.push({ r: fmul(fmul(x.r, y.r), frac(s.out)), root: s.in, pi: x.pi + y.pi });
    }
  return tidy(out);
}

/** 1/a, for one term, or for two whose roots clear when multiplied by the partner with the other sign. */
function invert(a: Exact): Exact | null {
  if (a.length === 1) {
    const [t] = a;
    // 1/(r√n) = √n/(rn)
    return tidy([{ r: frac(t.r.d, t.r.n * t.root), root: t.root, pi: -t.pi }]);
  }
  if (a.length !== 2 || a.some((t) => t.pi !== 0)) return null;
  const partner: Exact = [a[0], neg([a[1]])[0]];
  const bottom = mul(a, partner);
  const under = bottom && bottom.length === 1 ? invert(bottom) : null;
  return under && mul(partner, under);
}
export function div(a: Exact, b: Exact): Exact | null {
  const i = b.length ? invert(b) : null;
  return i && mul(a, i);
}

export function sqrt(a: Exact): Exact | null {
  if (!a.length) return [];
  const [t] = a;
  if (a.length > 1 || t.root !== ONE || t.pi % 2 !== 0 || t.r.n < ZERO) return null;
  const s = splitSquare(t.r.n * t.r.d);
  return s && tidy([{ r: frac(s.out, t.r.d), root: s.in, pi: t.pi / 2 }]);
}

export function power(a: Exact, n: number): Exact | null {
  if (!Number.isInteger(n) || Math.abs(n) > 200) return null;
  if (n < 0) {
    const up = power(a, -n);
    return up && div(whole(1), up);
  }
  let out: Exact | null = whole(1);
  for (let i = 0; i < n && out; i += 1) out = mul(out, a);
  return out;
}

/** The whole-number k-th root of a fraction, when there is one: ∛(8/27) = 2/3. */
export function wholeRoot(a: Exact, k: number): Exact | null {
  const r = asFrac(a);
  if (!r) return null;
  const root = (n: bigint): bigint | null => {
    const guess = BigInt(Math.round(Math.pow(Number(n), 1 / k)));
    return guess ** BigInt(k) === n ? guess : null;
  };
  const negative = r.n < ZERO;
  if (negative && k % 2 === 0) return null;
  const top = root(abs(r.n));
  const bottom = root(r.d);
  return top === null || bottom === null ? null : tidy([{ r: frac(negative ? -top : top, bottom), root: ONE, pi: 0 }]);
}

/** The value as one plain fraction, or null when it has a root or a π in it. */
export function asFrac(a: Exact): Frac | null {
  if (!a.length) return { n: ZERO, d: ONE };
  return a.length === 1 && a[0].root === ONE && a[0].pi === 0 ? a[0].r : null;
}

const ratioToNumber = ({ n, d }: Frac): number => {
  const [a, b] = [Number(n), Number(d)];
  return Number.isFinite(a) && Number.isFinite(b) ? a / b : NaN;
};
export const toNumber = (a: Exact): number =>
  a.reduce((sum, t) => sum + ratioToNumber(t.r) * Math.sqrt(Number(t.root)) * Math.pow(Math.PI, t.pi), 0);
