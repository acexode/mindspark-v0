import { asFrac, type Exact } from "./exact";
import type { Value } from "./types";

/** How an answer is shown. The full value is always what goes into the next sum. */
export const ROUNDINGS = [
  { id: "full", label: "Full", name: "All the digits" },
  { id: "1dp", label: "1 d.p.", name: "1 decimal place" },
  { id: "2dp", label: "2 d.p.", name: "2 decimal places" },
  { id: "3sf", label: "3 s.f.", name: "3 significant figures" },
  { id: "4sf", label: "4 s.f.", name: "4 significant figures" },
  { id: "sci", label: "×10ⁿ", name: "Standard form" },
] as const;
export type Rounding = (typeof ROUNDINGS)[number]["id"];

export interface Shown {
  /** "1,234.5" or, with a power of ten, the number before it. */
  text: string;
  /** The power of ten, when there is one. */
  exp: number | null;
  /** Digits were dropped. */
  rounded: boolean;
}

const FULL_DIGITS = 10;
const commas = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** The digits of |value| and where its point goes: 0.0123 is "123", −1. Up to 15 digits, or every one of a whole number. */
function digitsOf(v: Value): { digits: string; point: number } {
  const f = v.x && asFrac(v.x);
  if (f) {
    const top = f.n < BigInt(0) ? -f.n : f.n;
    // Long division, so 1.005 rounds on what was typed and not on the nearest binary number.
    const scale = 40;
    const long = ((top * BigInt(10) ** BigInt(scale)) / f.d).toString().padStart(scale + 1, "0");
    const text = long.replace(/^0+/, "");
    if (text) return { digits: text, point: text.length - scale };
  }
  const [mantissa, exp] = Math.abs(v.n).toExponential(14).split("e");
  // 0.49999999999999994 is 0.5: the last digit or two of a decimal are noise.
  const near = Number(Math.abs(v.n).toPrecision(13));
  const [m, e] = near.toExponential(14).split("e");
  return near === Number(`${mantissa}e${exp}`) ? { digits: mantissa.replace(".", ""), point: Number(exp) + 1 } : { digits: m.replace(".", ""), point: Number(e) + 1 };
}

/** Keeps `keep` digits, rounding half up. The point can move: 9.96 to 1 d.p. is 10.0. */
function cut(digits: string, point: number, keep: number): { digits: string; point: number; dropped: boolean } {
  if (keep < 0) return { digits: "", point, dropped: /[1-9]/.test(digits) };
  const kept = digits.slice(0, keep).padEnd(keep, "0");
  const rest = digits.slice(keep);
  const dropped = /[1-9]/.test(rest);
  if (!(rest[0] >= "5")) return { digits: kept, point, dropped };
  const up = (BigInt(kept || "0") + BigInt(1)).toString().padStart(keep, "0");
  return up.length > keep ? { digits: up, point: point + 1, dropped } : { digits: up, point, dropped };
}

function plain(digits: string, point: number): string {
  const int = point > 0 ? digits.slice(0, point).padEnd(point, "0") : "0";
  const dec = point > 0 ? digits.slice(point) : "0".repeat(-point) + digits;
  return `${commas(int)}${dec ? `.${dec}` : ""}`;
}
const trim = (digits: string) => digits.replace(/0+$/, "");

export function show(v: Value, rounding: Rounding = "full"): Shown {
  const sign = v.n < 0 ? "−" : "";
  if (v.n === 0) return { text: rounding.endsWith("dp") ? plain("0".repeat(Number(rounding[0])), 0) : "0", exp: null, rounded: false };
  const { digits, point } = digitsOf(v);
  const large = Math.abs(v.n) >= 1e12;
  const tiny = Math.abs(v.n) < 1e-6;
  const scientific = (keep: number): Shown => {
    const c = cut(digits, point, keep);
    return { text: `${sign}${plain(trim(c.digits) || "0", 1)}`, exp: c.point - 1, rounded: c.dropped };
  };
  if (rounding === "sci") return scientific(FULL_DIGITS);
  if (rounding.endsWith("dp")) {
    if (large) return scientific(FULL_DIGITS);
    const places = Number(rounding[0]);
    const c = cut(digits, point, point + places);
    const zero = !/[1-9]/.test(c.digits);
    if (zero) return { text: plain("0".repeat(places), 0), exp: null, rounded: true };
    // Rounding up from nothing (0.96 → 1.0) moves the point, and leaves one digit more than the places asked for.
    const text = c.digits.slice(0, c.point + places).padEnd(Math.max(c.point + places, 0), "0");
    return { text: `${sign}${plain(text, c.point)}`, exp: null, rounded: c.dropped };
  }
  if (rounding.endsWith("sf")) {
    const keep = Number(rounding[0]);
    const c = cut(digits, point, keep);
    const kept = c.digits.slice(0, keep);
    if (large || tiny) return { text: `${sign}${plain(kept, 1)}`, exp: c.point - 1, rounded: c.dropped };
    return { text: `${sign}${plain(kept, c.point)}`, exp: null, rounded: c.dropped };
  }
  if (large || tiny) return scientific(FULL_DIGITS);
  const keep = point >= FULL_DIGITS ? point : FULL_DIGITS;
  const c = cut(digits, point, keep);
  return { text: `${sign}${plain(c.point >= c.digits.length ? c.digits : c.digits.slice(0, c.point > 0 ? c.point : 0) + trim(c.digits.slice(Math.max(c.point, 0))), c.point)}`, exp: null, rounded: c.dropped };
}

/** What Copy puts on the clipboard: no commas, and a minus sign other programs can read. */
export const copyText = (s: Shown) => `${s.text.replace(/,/g, "").replace("−", "-")}${s.exp === null ? "" : ` × 10^${s.exp}`}`;

/** One part of an exact answer: 2√3/5 is top "2√3", bottom "5". */
export interface ExactPart {
  sign: "+" | "−";
  top: string;
  bottom: string | null;
}
const SUPERS = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const raise = (n: number) => (n === 1 ? "" : String(n).replace(/\d/g, (d) => SUPERS[Number(d)]));

/**
 * The exact form when it says more than the decimal does: a fraction, a root or a multiple of π. Null for a whole
 * number, or when it is too long to be of use.
 */
export function exactParts(x: Exact | null): ExactPart[] | null {
  if (!x || !x.length) return null;
  const f = asFrac(x);
  if (f && (f.d === BigInt(1) || f.d > BigInt(9999) || f.n > BigInt(999999) || f.n < BigInt(-999999))) return null;
  // One bottom for the lot: (√6 − √2)/4 would otherwise be two fractions.
  const parts = [...x].sort((a, b) => (a.root === b.root ? b.pi - a.pi : a.root === BigInt(1) ? -1 : b.root === BigInt(1) ? 1 : a.r.n > b.r.n ? -1 : 1));
  const out = parts.map(({ r, root, pi }): ExactPart => {
    const n = r.n < BigInt(0) ? -r.n : r.n;
    const symbols = `${root === BigInt(1) ? "" : `√${root}`}${pi > 0 ? `π${raise(pi)}` : ""}`;
    const under = pi < 0 ? `π${raise(-pi)}` : "";
    const top = `${n === BigInt(1) && symbols ? "" : n}${symbols}`;
    const bottom = `${r.d === BigInt(1) && under ? "" : r.d}${under}`;
    return { sign: r.n < BigInt(0) ? "−" : "+", top, bottom: bottom === "1" ? null : bottom };
  });
  return out.some((p) => p.top.length > 12 || (p.bottom?.length ?? 0) > 6) || out.length > 2 ? null : out;
}

/** 7/4 is 1 and 3/4. */
export function mixedNumber(x: Exact | null): { whole: string; top: string; bottom: string } | null {
  const f = x && asFrac(x);
  if (!f || f.d === BigInt(1) || f.d > BigInt(9999)) return null;
  const n = f.n < BigInt(0) ? -f.n : f.n;
  if (n < f.d || n > BigInt(999999)) return null;
  return { whole: `${f.n < BigInt(0) ? "−" : ""}${n / f.d}`, top: String(n % f.d), bottom: String(f.d) };
}

/** 36.87 as 36° 52′ 12″, to the nearest second. */
export function degreesMinutes(n: number): string | null {
  const seconds = Math.round(Math.abs(n) * 3600);
  if (seconds % 3600 === 0) return null;
  return `${n < 0 ? "−" : ""}${Math.floor(seconds / 3600)}° ${Math.floor((seconds % 3600) / 60)}′ ${seconds % 60}″`;
}

/** A number for a screen reader. */
export function inSpeech(v: Value, rounding: Rounding = "full"): string {
  const s = show(v, rounding);
  return `${s.text}${s.exp === null ? "" : ` times 10 to the power ${s.exp}`}`;
}
