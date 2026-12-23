import type { MathJson } from "./engine";
import { evaluate, freeSymbols, numberValue, sameNumber, seededPoints, symbolName, type Scope } from "./evaluate";
import { headOf, unwrap } from "./terms";

/**
 * Expressions with letters: whether two are equal, and whether one is in the form a question asked for (factorised,
 * expanded or simplified). Equality is by value at fixed points, positive ones so that school rules such as
 * √(x²) = x hold; the form is read from the line as written.
 */
export type RewriteGoal = "simplify" | "expand" | "factorise";

const POINTS = 14;

/** The same points every time. Half are under 1, where things like √(1 − x) are defined. */
function scopes(symbols: readonly string[]): Scope[] {
  const raw = seededPoints(POINTS * symbols.length, 19).map((n) => Math.abs(n));
  return Array.from({ length: POINTS }, (_, i) =>
    Object.fromEntries(symbols.map((s, j) => {
      const n = raw[i * symbols.length + j]!;
      return [s, i % 2 === 0 ? 0.31 + n : 0.05 + (n / 6.1) * 0.9];
    })),
  );
}

function symbolsOf(...parts: MathJson[]): string[] {
  return [...new Set(parts.flatMap((p) => [...freeSymbols(p)]))].sort();
}

/** True or false when the values settle it; null when too few points are defined, or only a sign is in doubt. */
export function equalExpressions(f: MathJson, g: MathJson): boolean | null {
  let used = 0;
  let different = 0;
  let sizeDiffers = false;
  for (const scope of scopes(symbolsOf(f, g))) {
    const [a, b] = [evaluate(f, scope), evaluate(g, scope)];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    used += 1;
    if (sameNumber(a, b, 1e-6)) continue;
    different += 1;
    if (!sameNumber(Math.abs(a), Math.abs(b), 1e-6)) sizeDiffers = true;
  }
  if (used < 4) return null;
  if (different === 0) return true;
  // √((a − b)²) is a − b or b − a depending on which is bigger: not something to mark wrong.
  const rooted = /"(Sqrt|Root|Abs)"|"Rational"/.test(JSON.stringify([f, g]));
  return !sizeDiffers && different < used && rooted ? null : false;
}

/** k when f = k·g everywhere we looked (k a number), else null. */
export function multiple(f: MathJson, g: MathJson): number | null {
  let k: number | null = null;
  let used = 0;
  for (const scope of scopes(symbolsOf(f, g))) {
    const [a, b] = [evaluate(f, scope), evaluate(g, scope)];
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b) < 1e-9) continue;
    if (k === null) k = a / b;
    else if (!sameNumber(k, a / b, 1e-6)) return null;
    used += 1;
  }
  return used >= 4 && k !== null && Math.abs(k) > 1e-12 ? k : null;
}

const isProduct = (json: MathJson) => headOf(json) === "Multiply" || headOf(json) === "InvisibleOperator";
const parts = (json: MathJson): MathJson[] => (Array.isArray(json) ? json.slice(1) : []);

/** The terms of a sum, nested ones too: ((a − b) + c) is a, −b, c. */
export function flatTerms(json: MathJson): MathJson[] {
  const inner = unwrap(json);
  const h = headOf(inner);
  const p = parts(inner);
  if (h === "Add") return p.flatMap(flatTerms);
  if (h === "Subtract" && p.length === 2) return [...flatTerms(p[0]!), ...flatTerms(p[1]!).map((t): MathJson => ["Negate", t])];
  return [inner];
}

/** The factors of a product, powers written out: −2x(x + 1)² is −1, 2, x, x + 1, x + 1. Null under a letter. */
function factorsOf(json: MathJson): MathJson[] | null {
  const inner = unwrap(json);
  const p = parts(inner);
  if (isProduct(inner)) return joined(p.map(factorsOf));
  if (headOf(inner) === "Negate") return joined([[-1], factorsOf(p[0]!)]);
  if (headOf(inner) === "Power") {
    const n = numberValue(p[1]!);
    if (n !== null && Number.isInteger(n) && n > 0 && n <= 8 && freeSymbols(p[0]!).size > 0) return joined(Array.from({ length: n }, () => factorsOf(p[0]!)));
  }
  if (headOf(inner) === "Divide" && freeSymbols(p[1]!).size === 0) return joined([factorsOf(p[0]!), [["Divide", 1, p[1]!]]]);
  if (headOf(inner) === "Divide") return null;
  return [inner];
}

const joined = (lists: Array<MathJson[] | null>): MathJson[] | null => (lists.some((l) => l === null) ? null : (lists as MathJson[][]).flat());

function split(json: MathJson): { constant: number; letters: MathJson[] } | null {
  const all = factorsOf(json);
  if (!all) return null;
  const letters = all.filter((f) => freeSymbols(f).size > 0);
  return { letters, constant: all.filter((f) => freeSymbols(f).size === 0).reduce<number>((k, f) => k * evaluate(f), 1) };
}

/** a·x + b·y + c with whole numbers and nothing left to take out: it cannot be factorised further. */
function plainLinear(json: MathJson): boolean {
  const symbols = symbolsOf(json);
  const zero = Object.fromEntries(symbols.map((s) => [s, 0]));
  const c = evaluate(json, zero);
  const by = symbols.map((s) => evaluate(json, { ...zero, [s]: 1 }) - c);
  if (![c, ...by].every((n) => Number.isFinite(n) && sameNumber(n, Math.round(n)))) return false;
  const linear = scopes(symbols).every((at) => sameNumber(evaluate(json, at), symbols.reduce((sum, s, i) => sum + by[i]! * at[s]!, c)));
  return linear && [c, ...by].map((n) => Math.round(Math.abs(n))).reduce(gcd) === 1;
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/** Fully factorised: the same factors as the key (in any order, signs shared as the student likes). */
function isFactorised(json: MathJson, key: MathJson | null): boolean {
  const mine = split(json);
  if (!mine || mine.letters.length === 0) return false;
  if (mine.letters.length === 1 && sameNumber(Math.abs(mine.constant), 1)) return false;
  if (key === null) return Number.isInteger(mine.constant) && mine.letters.every(plainLinear);
  const wanted = split(key);
  if (!wanted || wanted.letters.length !== mine.letters.length || !sameNumber(Math.abs(wanted.constant), Math.abs(mine.constant))) return false;
  const left = [...wanted.letters];
  return mine.letters.every((f) => {
    const at = left.findIndex((g) => {
      const k = multiple(f, g);
      return k !== null && sameNumber(Math.abs(k), 1);
    });
    if (at === -1) return false;
    left.splice(at, 1);
    return true;
  });
}

/** One term such as −3x²y: its number and its letters ("x^2 y^1"); null when it is not a single term. */
function monomial(json: MathJson): { coefficient: number; letters: string; tidy: boolean } | null {
  const inner = unwrap(json);
  if (freeSymbols(inner).size === 0) {
    const value = evaluate(inner);
    return Number.isFinite(value) ? { coefficient: value, letters: "", tidy: isOneNumber(inner) } : null;
  }
  const powers = new Map<string, number>();
  let coefficient = 1;
  let numbers = 0;
  let tidy = true;
  const visit = (node: MathJson): boolean => {
    const n = unwrap(node);
    const p = parts(n);
    const name = symbolName(n);
    if (name) return add(name, 1);
    if (freeSymbols(n).size === 0) {
      numbers += 1;
      tidy &&= isOneNumber(n);
      coefficient *= evaluate(n);
      return Number.isFinite(coefficient);
    }
    if (isProduct(n)) return p.every(visit);
    if (headOf(n) === "Negate") {
      coefficient *= -1;
      return visit(p[0]!);
    }
    if (headOf(n) === "Power" && symbolName(p[0]!) && freeSymbols(p[1]!).size === 0) {
      tidy &&= isOneNumber(p[1]!);
      return add(symbolName(p[0]!)!, evaluate(p[1]!));
    }
    if (headOf(n) === "Divide" && freeSymbols(p[1]!).size === 0) {
      coefficient /= evaluate(p[1]!);
      const top = monomial(p[0]!);
      // 6x/3 can still be divided; x/3 and 2x/3 cannot.
      const [a, b] = [top?.coefficient ?? NaN, evaluate(p[1]!)];
      if (!Number.isInteger(a) || !Number.isInteger(b) || gcd(Math.abs(a), Math.abs(b)) !== 1) tidy = false;
      return visit(p[0]!);
    }
    return false;
  };
  const add = (name: string, by: number) => {
    if (powers.has(name)) tidy = false;
    powers.set(name, (powers.get(name) ?? 0) + by);
    return true;
  };
  if (!visit(inner)) return null;
  if (numbers > 1) tidy = false;
  return { coefficient, letters: [...powers].sort(([a], [b]) => a.localeCompare(b)).map(([s, n]) => `${s}^${n}`).join(" "), tidy };
}

/** 3, 0.5, 3/4 or −2, not 2 × 3. */
function isOneNumber(json: MathJson): boolean {
  const n = unwrap(json);
  if (numberValue(n) !== null) return true;
  const p = parts(n);
  if (headOf(n) === "Negate") return isOneNumber(p[0]!);
  const [a, b] = p.map((x) => numberValue(x));
  return headOf(n) === "Divide" && Number.isInteger(a ?? NaN) && Number.isInteger(b ?? NaN) && gcd(Math.abs(a!), Math.abs(b!)) === 1;
}

/** Every bracket multiplied out and like terms collected. */
function isExpanded(json: MathJson): boolean {
  const terms = flatTerms(json).map(monomial);
  if (terms.some((t) => t === null || !t.tidy)) return false;
  return new Set(terms.map((t) => t!.letters)).size === terms.length;
}

/** Numbers and letters written: 4x + 7x is 4, 11x is 2. */
function size(json: MathJson): number {
  const inner = unwrap(json);
  return Array.isArray(inner) ? parts(inner).reduce<number>((sum, p) => sum + size(p), 0) : 1;
}

/** Nothing left to collect, multiply or cancel anywhere in it. */
function isTidy(json: MathJson): boolean {
  const n = unwrap(json);
  if (!Array.isArray(n)) return true;
  const single = monomial(n);
  if (single) return single.tidy;
  if (headOf(n) === "Add" || headOf(n) === "Subtract") {
    const terms = flatTerms(n);
    const letters = terms.map(monomial).filter((t) => t !== null).map((t) => t.letters);
    return new Set(letters).size === letters.length && terms.every(isTidy);
  }
  if (headOf(n) === "Divide") {
    const [top, bottom] = [n[1]!, n[2]!];
    return isTidy(top) && isTidy(bottom) && !sharesFactor(top, bottom);
  }
  if (isProduct(n)) {
    const factors = factorsOf(n);
    if (factors && factors.filter((f) => freeSymbols(f).size === 0 && evaluate(f) !== -1).length > 1) return false;
  }
  return parts(n).every(isTidy);
}

/** The number that divides every term of a sum: 3 in 6x + 9. */
function content(json: MathJson): number {
  const numbers = flatTerms(json).map((t) => monomial(t)?.coefficient ?? 1);
  return numbers.every((k) => sameNumber(k, Math.round(k))) ? numbers.map((k) => Math.round(Math.abs(k))).reduce(gcd) : 1;
}

function sharesFactor(top: MathJson, bottom: MathJson): boolean {
  const [a, b] = [split(top), split(bottom)];
  if (!a || !b) return false;
  if (a.letters.some((f) => b.letters.some((g) => multiple(f, g) !== null))) return true;
  const whole = (s: { constant: number; letters: MathJson[] }) => Math.round(Math.abs(s.constant)) * s.letters.map(content).reduce((x, y) => x * y, 1);
  return gcd(whole(a), whole(b)) > 1;
}

/**
 * Whether a line, as written, is the finished answer. With a key (a bank question) a simplified line must also be about
 * as short as the key; without one (homework) only forms that are certainly finished count.
 */
export function isFinished(raw: MathJson, goal: RewriteGoal, key: MathJson | null): boolean {
  if (goal === "factorise") return isFactorised(raw, key);
  if (goal === "expand") return isExpanded(raw);
  if (key === null) {
    const n = unwrap(raw);
    return isExpanded(n) || (headOf(n) === "Divide" && isTidy(n) && parts(n).every((p) => isExpanded(p)));
  }
  return isTidy(raw) && size(raw) <= size(key) + 1;
}
