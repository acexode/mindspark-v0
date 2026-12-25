import { readMaths } from "./value";

/** "x > 3", "-2 <= x < 5", "x > -2 and x <= 5", "y >= 2x + 1": each as "a·x + b·y + c > 0" (or ≥ 0), so two ways of writing one agree. */
interface Side {
  strict: boolean;
  /** Letters in order, scaled so that the biggest number in front is 1. */
  letters: Record<string, number>;
  constant: number;
}
export interface Inequality {
  sides: Side[];
  /** A letter stands alone on one side of each statement: it has been solved. */
  solved: boolean;
  latex: string;
}

const SIGN: Record<string, string> = { "<": "<", ">": ">", "<=": "\\leq", ">=": "\\geq" };

function linear(left: string, right: string, sign: string): Side | null {
  const [l, r] = [readMaths(left), readMaths(right)];
  if (!l || !r) return null;
  const letters = [...new Set([...l.letters, ...r.letters])].sort();
  if (letters.length === 0) return null;
  const direction = sign.startsWith(">") ? 1 : -1;
  const f = (at: Record<string, number>) => direction * (l.at(at) - r.at(at));
  const zero = Object.fromEntries(letters.map((x) => [x, 0]));
  const c = f(zero);
  const by = letters.map((x) => f({ ...zero, [x]: 1 }) - c);
  const point = Object.fromEntries(letters.map((x, i) => [x, 2.37 + i * 1.91]));
  const expected = letters.reduce((sum, x, i) => sum + by[i]! * point[x]!, c);
  const scale = Math.max(...by.map(Math.abs));
  if (![c, scale, f(point)].every(Number.isFinite) || scale < 1e-12 || Math.abs(f(point) - expected) > 1e-7 * Math.max(1, Math.abs(expected))) return null;
  return { strict: sign.length === 1, letters: Object.fromEntries(letters.map((x, i) => [x, by[i]! / scale])), constant: c / scale };
}

/** Null when it is not an inequality we can read (in the first power of its letters). */
export function parseInequality(text: string): Inequality | null {
  const plain = text.slice(0, 120).replace(/[≤⩽]|=<|<\s+=/g, "<=").replace(/[≥⩾]|=>|>\s+=/g, ">=");
  const sides: Side[] = [];
  const latex: string[] = [];
  let solved = true;
  for (const statement of plain.split(/\s*(?:,|;|\band\b)\s*/i)) {
    const signs = statement.match(/[<>]=?/g) ?? [];
    const parts = statement.split(/[<>]=?/).map((part) => part.trim());
    if (signs.length < 1 || signs.length > 2 || (signs.length === 2 && signs[0]![0] !== signs[1]![0])) return null;
    for (const [i, sign] of signs.entries()) {
      const side = linear(parts[i]!, parts[i + 1]!, sign);
      if (!side) return null;
      sides.push(side);
      solved &&= [parts[i]!, parts[i + 1]!].some((part) => /^[a-z]$/i.test(part));
    }
    latex.push(parts.map((part, i) => `${readMaths(part)?.latex ?? ""}${signs[i] ? ` ${SIGN[signs[i]]} ` : ""}`).join(""));
  }
  return { sides, solved, latex: latex.join("\\text{ and }") };
}

/** "same", "rounded" (an end such as 10/3 given as 3.33), "ends" (right numbers, but an end wrongly in or out) or "different". */
export function compareInequalities(key: Inequality, typed: Inequality): "same" | "rounded" | "ends" | "different" {
  if (key.sides.length !== typed.sides.length) return "different";
  const left = [...typed.sides];
  let result: "same" | "rounded" | "ends" = "same";
  for (const side of key.sides) {
    const at = left.findIndex((other) => {
      const names = Object.keys(side.letters);
      return names.length === Object.keys(other.letters).length && names.every((x) => close(side.letters[x]!, other.letters[x] ?? Number.NaN, 1e-9)) && close(side.constant, other.constant, 5e-3);
    });
    if (at === -1) return "different";
    const [other] = left.splice(at, 1);
    if (!close(side.constant, other!.constant, 1e-9)) {
      // 3.33 for 10/3 is a rounding; 3.01 for 3 is a different answer.
      if (close(side.constant * 1000, Math.round(side.constant * 1000), 1e-9)) return "different";
      if (result === "same") result = "rounded";
    }
    if (side.strict !== other!.strict) result = "ends";
  }
  return result;
}

const close = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance * Math.max(1, Math.abs(a));
