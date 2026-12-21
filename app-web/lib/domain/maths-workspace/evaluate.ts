import type { MathJson } from "./engine";

/**
 * Numbers from canonical MathJSON. Anything we do not know how to work out is NaN, never a guess, so a line we
 * cannot read is "can't check" rather than "wrong".
 */
const CONSTANTS: Record<string, number> = { Pi: Math.PI, ExponentialE: Math.E };

export type Scope = Readonly<Record<string, number>>;

export function numberValue(json: MathJson): number | null {
  if (typeof json === "number") return json;
  if (typeof json === "object" && !Array.isArray(json) && "num" in json) return Number(json.num.replace(/[^0-9eE+\-.]/g, ""));
  if (typeof json === "string" && json in CONSTANTS) return CONSTANTS[json]!;
  return null;
}

export function symbolName(json: MathJson): string | null {
  if (typeof json === "string" && !(json in CONSTANTS) && /^[A-Za-z][A-Za-z0-9_]*$/.test(json)) return json;
  if (typeof json === "object" && !Array.isArray(json) && "sym" in json) return json.sym;
  return null;
}

const NAMED_FUNCTIONS = new Set(["Sin", "Cos", "Tan", "Ln", "Log", "Exp", "Abs", "Sqrt", "Root", "Lb", "Lg"]);

/** Free letters in an expression (Pi and e excluded), e.g. ["x"] for 2x + 3 = 7. */
export function freeSymbols(json: MathJson, found = new Set<string>()): Set<string> {
  const name = symbolName(json);
  if (name && !NAMED_FUNCTIONS.has(name)) found.add(name);
  if (Array.isArray(json)) json.slice(1).forEach((part) => freeSymbols(part, found));
  return found;
}

function args(json: MathJson[], scope: Scope): number[] {
  return json.slice(1).map((part) => evaluate(part, scope));
}

function power(base: number, exponent: number): number {
  // Real odd roots of negatives: (-8)^(1/3) is -2 in school maths, not NaN.
  if (base < 0 && !Number.isInteger(exponent)) {
    const inverse = 1 / exponent;
    if (Math.abs(inverse - Math.round(inverse)) < 1e-9 && Math.round(inverse) % 2 !== 0) return -Math.pow(-base, exponent);
  }
  return Math.pow(base, exponent);
}

export function evaluate(json: MathJson, scope: Scope = {}): number {
  const n = numberValue(json);
  if (n !== null) return n;
  const name = symbolName(json);
  if (name) return scope[name] ?? NaN;
  if (!Array.isArray(json) || typeof json[0] !== "string") return NaN;

  const head = json[0];
  const v = args(json, scope);
  switch (head) {
    case "Add":
      return v.reduce((a, b) => a + b, 0);
    case "Subtract":
      return v.length === 1 ? -v[0]! : v.slice(1).reduce((a, b) => a - b, v[0]!);
    case "Multiply":
      return v.reduce((a, b) => a * b, 1);
    case "InvisibleOperator": {
      // As written: 2x is a product, but 1\frac{1}{2} is the mixed number one and a half.
      const [, first, second] = json;
      const fraction = Array.isArray(second) && (second[0] === "Divide" || second[0] === "Rational");
      if (json.length === 3 && fraction && Number.isInteger(numberValue(first!) ?? NaN)) return v[0]! + v[1]!;
      return v.reduce((a, b) => a * b, 1);
    }
    case "Divide":
    case "Rational":
      return v[1] === 0 ? NaN : v[0]! / v[1]!;
    case "Negate":
      return -v[0]!;
    case "Power":
      return power(v[0]!, v[1]!);
    case "Square":
      return v[0]! * v[0]!;
    case "Sqrt":
      return v[0]! < 0 ? NaN : Math.sqrt(v[0]!);
    case "Root":
      return power(v[0]!, 1 / v[1]!);
    case "Abs":
      return Math.abs(v[0]!);
    case "Exp":
      return Math.exp(v[0]!);
    case "Ln":
      return v[0]! <= 0 ? NaN : Math.log(v[0]!);
    case "Lg":
      return v[0]! <= 0 ? NaN : Math.log10(v[0]!);
    case "Lb":
      return v[0]! <= 0 ? NaN : Math.log2(v[0]!);
    case "Log": {
      const base = v.length > 1 ? v[1]! : 10;
      return v[0]! <= 0 || base <= 0 || base === 1 ? NaN : Math.log(v[0]!) / Math.log(base);
    }
    case "Sin":
      return Math.sin(v[0]!);
    case "Cos":
      return Math.cos(v[0]!);
    case "Tan":
      return Math.abs(Math.cos(v[0]!)) < 1e-12 ? NaN : Math.tan(v[0]!);
    case "Delimiter":
      return v.length === 1 ? v[0]! : NaN;
    case "Complex":
      return v[1] === 0 ? v[0]! : NaN;
    default:
      return NaN;
  }
}

/** Two numbers equal for our purposes: close relative to their size (answers like 1/3 arrive as decimals). */
export function sameNumber(a: number, b: number, tolerance = 1e-7): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a), Math.abs(b));
}

/** A small seeded generator, so "random points" give the same verdict every time a line is checked. */
export function seededPoints(count: number, seed = 7): number[] {
  let state = seed >>> 0;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  // Spread over [-6, 6], away from whole numbers, where a factor like (x - 2) would vanish by accident.
  return Array.from({ length: count }, () => Math.round((next() * 12 - 6) * 1e6) / 1e6 + 0.0137);
}
