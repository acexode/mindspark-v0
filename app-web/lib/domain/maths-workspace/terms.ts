import type { MathJson } from "./engine";
import { evaluate, numberValue, sameNumber, seededPoints } from "./evaluate";

/** Helpers for comparing expressions in one unknown by their values at fixed "random" points. */
export type Fn = (x: number) => number;

const POINTS = seededPoints(10, 3);

export function fnOf(json: MathJson, variable: string): Fn {
  return (x) => evaluate(json, { [variable]: x });
}

export const minus = (f: Fn, g: Fn): Fn => (x) => f(x) - g(x);

/** k when f = k·g at every point where both are defined (k ≠ 0), else null. */
export function ratio(f: Fn, g: Fn): number | null {
  let k: number | null = null;
  let used = 0;
  for (const x of POINTS) {
    const a = f(x);
    const b = g(x);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (Math.abs(b) < 1e-9) {
      if (Math.abs(a) > 1e-7) return null;
      continue;
    }
    const r = a / b;
    if (k === null) k = r;
    else if (!sameNumber(k, r, 1e-6)) return null;
    used += 1;
  }
  return used >= 4 && k !== null && Math.abs(k) > 1e-12 ? k : null;
}

/** c when f − g is the same number c at every defined point, else null. */
export function offset(f: Fn, g: Fn): number | null {
  let c: number | null = null;
  let used = 0;
  for (const x of POINTS) {
    const d = f(x) - g(x);
    if (!Number.isFinite(d)) continue;
    if (c === null) c = d;
    else if (!sameNumber(c, d, 1e-6)) return null;
    used += 1;
  }
  return used >= 4 ? c : null;
}

export const same = (f: Fn, g: Fn): boolean => {
  const c = offset(f, g);
  return c !== null && Math.abs(c) < 1e-9;
};

/** f = k·g + c for some k ≠ 0 and c ≠ 0: the working is right apart from one number. */
export function offByConstant(f: Fn, g: Fn): boolean {
  const h = 1e-4;
  const k = ratio((x) => (f(x + h) - f(x - h)) / (2 * h), (x) => (g(x + h) - g(x - h)) / (2 * h));
  if (k === null) return false;
  const c = offset(f, (x) => k * g(x));
  return c !== null && Math.abs(c) > 1e-6;
}

export function headOf(json: MathJson): string | null {
  return Array.isArray(json) && typeof json[0] === "string" ? json[0] : null;
}

/** Brackets as written, (x + 2), are a "Delimiter" around the sum. */
export function unwrap(json: MathJson): MathJson {
  return headOf(json) === "Delimiter" && (json as MathJson[]).length === 2 ? unwrap((json as MathJson[])[1]!) : json;
}

const isSum = (json: MathJson) => headOf(unwrap(json)) === "Add" || headOf(unwrap(json)) === "Subtract";

/** The terms of a sum: 2x − 3 + x² is [2x, −3, x²]. */
export function termsOf(json: MathJson): MathJson[] {
  const inner = unwrap(json);
  const h = headOf(inner);
  if (h === "Add") return (inner as MathJson[]).slice(1);
  if (h === "Subtract") {
    const [first, ...rest] = (inner as MathJson[]).slice(1);
    return [first!, ...rest.map((t): MathJson => ["Negate", t])];
  }
  return [inner];
}

export function dependsOn(json: MathJson, variable: string): boolean {
  if (json === variable) return true;
  return Array.isArray(json) && json.slice(1).some((part) => dependsOn(part, variable));
}

/** Every node of a tree, depth first, with a way to rebuild the tree with that node replaced. */
export function* nodes(json: MathJson, rebuild: (by: MathJson) => MathJson = (by) => by): Generator<{ node: MathJson; replace: (by: MathJson) => MathJson }> {
  yield { node: json, replace: rebuild };
  if (!Array.isArray(json)) return;
  for (let i = 1; i < json.length; i++) {
    yield* nodes(json[i]!, (by) => rebuild(json.map((part, j) => (j === i ? by : part))));
  }
}

/** (a + b)² written as a² + b², the classic slip. */
export function squareOfSumSlip(json: MathJson): MathJson | null {
  for (const { node, replace } of nodes(json)) {
    if (headOf(node) !== "Power" || numberValue((node as MathJson[])[2]!) !== 2) continue;
    const base = (node as MathJson[])[1]!;
    if (!isSum(base)) continue;
    return replace(["Add", ...termsOf(base).map((t): MathJson => ["Power", t, 2])]);
  }
  return null;
}

/** The number in front of a bracket when it is negative: −(…) is −1, −3(…) or (−3)(…) is −3. */
function negativeFactor(node: MathJson): { factor: number; inner: MathJson } | null {
  const h = headOf(node);
  const p = Array.isArray(node) ? node.slice(1) : [];
  if (h === "Negate" && isSum(p[0]!)) return { factor: -1, inner: p[0]! };
  if ((h === "Multiply" || h === "InvisibleOperator") && p.length === 2 && isSum(p[1]!)) {
    const n = headOf(p[0]!) === "Negate" ? -(numberValue((p[0] as MathJson[])[1]!) ?? NaN) : numberValue(p[0]!);
    if (n !== null && n < 0) return { factor: n, inner: p[1]! };
  }
  return null;
}

/** −3(x − 2) multiplied out with the minus on the first term only: −3x − 6. Returns the bracket and the slipped tree. */
export function bracketSignSlips(json: MathJson): Array<{ bracket: MathJson; slipped: MathJson }> {
  const found: Array<{ bracket: MathJson; slipped: MathJson }> = [];
  const wrongly = (factor: number, inner: MathJson): MathJson => {
    const [first, ...rest] = termsOf(inner);
    return ["Add", ["Multiply", factor, first!], ...rest.map((t): MathJson => ["Multiply", -factor, t])];
  };
  for (const { node, replace } of nodes(json)) {
    const negative = negativeFactor(node);
    if (negative) {
      found.push({ bracket: node, slipped: replace(wrongly(negative.factor, negative.inner)) });
      continue;
    }
    // a − (b + c) written as a − b + c
    if (headOf(node) === "Subtract" && (node as MathJson[]).length === 3 && isSum((node as MathJson[])[2]!)) {
      const [, a, bracket] = node as [string, MathJson, MathJson];
      found.push({ bracket: ["Negate", bracket], slipped: replace(["Add", a, wrongly(-1, bracket)]) });
    }
    // a − 2(b − c) written as a − 2b − 2c
    if (headOf(node) === "Subtract" && (node as MathJson[]).length === 3) {
      const [, a, product] = node as [string, MathJson, MathJson];
      const p = headOf(product) === "InvisibleOperator" || headOf(product) === "Multiply" ? (product as MathJson[]).slice(1) : [];
      const k = p.length === 2 && isSum(p[1]!) ? numberValue(p[0]!) : null;
      if (k !== null && k > 0) found.push({ bracket: ["Negate", product], slipped: replace(["Add", a, wrongly(-k, p[1]!)]) });
    }
  }
  return found;
}

export function hasRadicalIn(json: MathJson, variable: string): boolean {
  for (const { node } of nodes(json)) {
    const h = headOf(node);
    if ((h === "Sqrt" || h === "Root") && dependsOn(node, variable)) return true;
    if (h === "Power" && dependsOn((node as MathJson[])[1]!, variable)) {
      const e = numberValue((node as MathJson[])[2]!);
      if (e !== null && !Number.isInteger(e)) return true;
    }
  }
  return false;
}

export function hasBrackets(json: MathJson): boolean {
  for (const { node } of nodes(json)) {
    const h = headOf(node);
    if ((h === "Multiply" || h === "InvisibleOperator" || h === "Negate" || h === "Subtract") && (node as MathJson[]).slice(1).some((p, i) => isSum(p) && (h !== "Subtract" || i > 0))) {
      return true;
    }
    if (h === "Power" && isSum((node as MathJson[])[1]!)) return true;
  }
  return false;
}

const LOGS = new Set(["Log", "Ln", "Lg", "Lb"]);
const key = (json: MathJson) => JSON.stringify(unwrap(json));

/**
 * Cancelling across a fraction: (x + 6)/3 written as x + 2 (only one term divided), or (x + 3)/(x + 5) written as
 * 3/5 (a term struck out of the top and the bottom). Returns each slipped tree; the fraction is named in the hint.
 */
export function fractionCancelSlips(json: MathJson): Array<{ fraction: MathJson; slipped: MathJson }> {
  const found: Array<{ fraction: MathJson; slipped: MathJson }> = [];
  for (const { node, replace } of nodes(json)) {
    if (headOf(node) !== "Divide" || (node as MathJson[]).length !== 3) continue;
    const [, top, bottom] = node as [string, MathJson, MathJson];
    if (!isSum(top)) continue;
    const terms = termsOf(top);
    if (!isSum(bottom)) {
      terms.forEach((_, i) => {
        found.push({ fraction: node, slipped: replace(["Add", ...terms.map((t, j): MathJson => (j === i ? ["Divide", t, bottom] : t))]) });
      });
      continue;
    }
    const below = termsOf(bottom);
    for (const t of terms) {
      const at = below.findIndex((b) => key(b) === key(t));
      if (at === -1) continue;
      const restTop = terms.filter((x) => x !== t);
      const restBottom = below.filter((_, j) => j !== at);
      if (restTop.length === 0 || restBottom.length === 0) continue;
      const sum = (xs: MathJson[]): MathJson => (xs.length === 1 ? xs[0]! : ["Add", ...xs]);
      found.push({ fraction: node, slipped: replace(["Divide", sum(restTop), sum(restBottom)]) });
    }
  }
  return found;
}

/**
 * Log laws applied to the numbers: log(a + b) as log a + log b, and back again (log a + log b as log(a + b)); the
 * same for a difference and for log(ab) as log a × log b.
 */
export function logSumSlips(json: MathJson): MathJson[] {
  const found: MathJson[] = [];
  for (const { node, replace } of nodes(json)) {
    const h = headOf(node);
    if (h && LOGS.has(h) && (node as MathJson[]).length === 2) {
      const inner = unwrap((node as MathJson[])[1]!);
      const ih = headOf(inner);
      const args = Array.isArray(inner) ? inner.slice(1) : [];
      const logOf = (x: MathJson): MathJson => [h, x];
      if (ih === "Add") found.push(replace(["Add", ...args.map(logOf)]));
      if (ih === "Subtract" && args.length === 2) found.push(replace(["Subtract", logOf(args[0]!), logOf(args[1]!)]));
      if ((ih === "Multiply" || ih === "InvisibleOperator") && args.length === 2) found.push(replace(["Multiply", logOf(args[0]!), logOf(args[1]!)]));
      continue;
    }
    if (h !== "Add" && h !== "Subtract") continue;
    const parts = (node as MathJson[]).slice(1);
    const head = headOf(parts[0]!);
    if (parts.length < 2 || !head || !LOGS.has(head) || !parts.every((p) => headOf(p) === head)) continue;
    found.push(replace([head, [h, ...parts.map((p) => (p as MathJson[])[1]!)]]));
  }
  return found;
}
