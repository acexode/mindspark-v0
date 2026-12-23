import * as X from "./exact";
import { CalcError, type AngleMode, type Value } from "./types";

/** What each operation does to a value and to its exact form, with errors in plain words. */
export const make = (n: number, x: X.Exact | null = null): Value => {
  const v = x ? X.toNumber(x) : n;
  if (Number.isNaN(v)) return check({ n, x: null });
  return check({ n: v, x });
};
export const int = (n: number): Value => ({ n, x: X.whole(n) });

function check(v: Value): Value {
  if (Number.isNaN(v.n)) throw new CalcError("That has no value.");
  if (!Number.isFinite(v.n)) throw new CalcError("That number is too big to show.");
  return v;
}

/** 0.1 + 0.2 − 0.3 is 0, not 5.6e−17. */
const settle = (sum: number, a: number, b: number) => (Math.abs(sum) < 1e-14 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : sum);

export const plus = (a: Value, b: Value): Value => make(settle(a.n + b.n, a.n, b.n), a.x && b.x && X.add(a.x, b.x));
export const minus = (a: Value, b: Value): Value => plus(a, negate(b));
export const negate = (a: Value): Value => ({ n: a.n === 0 ? 0 : -a.n, x: a.x && X.neg(a.x) });
export const times = (a: Value, b: Value): Value => make(a.n * b.n, a.x && b.x && X.mul(a.x, b.x));
export function over(a: Value, b: Value): Value {
  if (b.n === 0) throw new CalcError("You can't divide by 0.");
  return make(a.n / b.n, a.x && b.x && X.div(a.x, b.x));
}

export function root(k: Value, a: Value): Value {
  if (k.n === 2) {
    if (a.n < 0) throw new CalcError("A negative number has no real square root.");
    return make(Math.sqrt(a.n), a.x && X.sqrt(a.x));
  }
  if (k.n === 0) throw new CalcError("There is no 0th root.");
  const odd = Number.isInteger(k.n) && Math.abs(k.n) % 2 === 1;
  if (a.n < 0 && !odd) throw new CalcError(Number.isInteger(k.n) ? "A negative number has no real even root." : "That has no real value.");
  if (k.n < 0 && a.n === 0) throw new CalcError("You can't divide by 0.");
  const size = k.n === 3 ? Math.cbrt(Math.abs(a.n)) : Math.pow(Math.abs(a.n), 1 / k.n);
  return make(a.n < 0 ? -size : size, a.x && k.x && Number.isInteger(k.n) && k.n > 0 ? X.wholeRoot(a.x, k.n) : null);
}

export function power(a: Value, b: Value): Value {
  if (a.n === 0 && b.n < 0) throw new CalcError("You can't divide by 0.");
  if (a.n === 0 && b.n === 0) throw new CalcError("0 to the power 0 has no value.");
  if (Number.isInteger(b.n)) return make(Math.pow(a.n, b.n), a.x && X.power(a.x, b.n));
  // A fraction power is a root of a power: 8^(2/3) is 4, and (−8)^(1/3) is −2.
  const f = b.x && X.asFrac(b.x);
  if (f && f.d <= BigInt(99)) return power(root(int(Number(f.d)), a), int(Number(f.n)));
  if (a.n < 0) throw new CalcError("A negative number to that power has no real value.");
  return make(Math.pow(a.n, b.n));
}

const isWhole = (v: Value) => Number.isInteger(v.n) && v.n >= 0;

export function factorial(a: Value): Value {
  if (!isWhole(a)) throw new CalcError("Factorial (!) needs a whole number, 0 or more.");
  if (a.n > 170) throw new CalcError("That number is too big to show.");
  let out = 1;
  let exact = BigInt(1);
  for (let i = 2; i <= a.n; i += 1) {
    out *= i;
    exact *= BigInt(i);
  }
  return { n: out, x: a.n <= 30 ? X.whole(exact) : null };
}

/** nPr, and nCr when `ordered` is false. */
export function choose(n: Value, r: Value, ordered: boolean): Value {
  if (!isWhole(n) || !isWhole(r)) throw new CalcError(`${ordered ? "nPr" : "nCr"} needs whole numbers, 0 or more.`);
  if (r.n > n.n) return int(0);
  const steps = ordered ? r.n : Math.min(r.n, n.n - r.n);
  if (steps > 5000) throw new CalcError("That number is too big to show.");
  let out = BigInt(1);
  for (let i = 0; i < steps; i += 1) {
    out *= BigInt(n.n - i);
    if (!ordered) out /= BigInt(i + 1);
  }
  return make(Number(out), X.whole(out));
}

/** Sine at 0°, 15°, … 90°, exactly. */
const SINES: X.Exact[] = (() => {
  const r = (n: number) => X.sqrt(X.whole(n)) as X.Exact;
  const quarter = (a: X.Exact) => X.mul(a, X.ratio(1, 4)) as X.Exact;
  const half = (a: X.Exact) => X.mul(a, X.ratio(1, 2)) as X.Exact;
  return [[], quarter(X.add(r(6), X.neg(r(2))) as X.Exact), X.ratio(1, 2), half(r(2)), half(r(3)), quarter(X.add(r(6), r(2)) as X.Exact), X.whole(1)];
})();

/** The angle in degrees, when it is known exactly as a fraction of a turn. */
function exactDegrees(a: Value, mode: AngleMode): number | null {
  if (!a.x) return null;
  const f = mode === "deg" ? X.asFrac(a.x) : X.asFrac(X.div(X.mul(a.x, X.whole(180)) ?? [], X.PI) ?? X.PI);
  return f && f.d === BigInt(1) ? Number(((f.n % BigInt(360)) + BigInt(360)) % BigInt(360)) : null;
}

function sine(a: Value, mode: AngleMode, shift = 0): Value {
  const whole = exactDegrees(a, mode);
  if (whole !== null) {
    const deg = (whole + shift) % 360;
    const down = deg >= 180;
    const half = deg % 180;
    const acute = half > 90 ? 180 - half : half;
    const v = acute % 15 === 0 ? make(0, SINES[acute / 15]) : make(Math.sin((acute * Math.PI) / 180));
    return down ? negate(v) : v;
  }
  const radians = mode === "deg" ? ((a.n % 360) * Math.PI) / 180 : a.n;
  return make(shift ? Math.cos(radians) : Math.sin(radians));
}

export const sin = (a: Value, mode: AngleMode) => sine(a, mode);
export const cos = (a: Value, mode: AngleMode) => sine(a, mode, 90);
export function tan(a: Value, mode: AngleMode): Value {
  const bottom = cos(a, mode);
  if (bottom.n === 0) throw new CalcError(mode === "deg" ? "tan has no value at 90°, 270° and so on." : "tan has no value at π/2, 3π/2 and so on.");
  return over(sin(a, mode), bottom);
}

/** An inverse function's answer: exact when it is one of the 15° angles. */
function angleOut(radians: number, back: (v: Value, mode: AngleMode) => Value, a: Value, mode: AngleMode): Value {
  const deg = (radians * 180) / Math.PI;
  const near = Math.round(deg / 15) * 15;
  if (Math.abs(deg - near) < 1e-9 && a.x && Math.abs(near) !== 90) {
    const check = back(int(near), "deg").x;
    const gap = check && X.add(check, X.neg(a.x));
    if (gap && gap.length === 0) return mode === "deg" ? int(near) : make(radians, X.mul(X.PI, X.ratio(near, 180)));
  }
  if (Math.abs(near) === 90 && Math.abs(deg - near) < 1e-12) return mode === "deg" ? int(near) : make(radians, X.mul(X.PI, X.ratio(near, 180)));
  return make(mode === "deg" ? deg : radians);
}
export function asin(a: Value, mode: AngleMode): Value {
  if (Math.abs(a.n) > 1) throw new CalcError("sin⁻¹ needs a number from −1 to 1.");
  return angleOut(Math.asin(a.n), sin, a, mode);
}
export function acos(a: Value, mode: AngleMode): Value {
  if (Math.abs(a.n) > 1) throw new CalcError("cos⁻¹ needs a number from −1 to 1.");
  return a.n === 0 ? angleOut(Math.PI / 2, cos, a, mode) : angleOut(Math.acos(a.n), cos, a, mode);
}
export const atan = (a: Value, mode: AngleMode) => angleOut(Math.atan(a.n), tan, a, mode);

export function log(a: Value): Value {
  if (a.n <= 0) throw new CalcError("log needs a number greater than 0.");
  const v = Math.log10(a.n);
  const near = Math.round(v);
  const ten = Math.abs(v - near) < 1e-12 && a.x ? X.power(X.whole(10), near) : null;
  const same = ten && a.x && X.add(ten, X.neg(a.x));
  return same && same.length === 0 ? int(near) : make(v);
}
export function ln(a: Value): Value {
  if (a.n <= 0) throw new CalcError("ln needs a number greater than 0.");
  return a.n === 1 ? int(0) : a.n === Math.E ? int(1) : make(Math.log(a.n));
}
