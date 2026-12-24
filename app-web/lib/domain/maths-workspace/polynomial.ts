import type { MathJson } from "./engine";
import { evaluate } from "./evaluate";
import { dependsOn, headOf } from "./terms";

/** Highest power of the unknown, or null when it is not a polynomial (a root, a fraction with x below, a power of x). */
export function polynomialDegree(json: MathJson, variable: string): number | null {
  if (!dependsOn(json, variable)) return 0;
  if (json === variable) return 1;
  const h = headOf(json);
  const p = Array.isArray(json) ? json.slice(1) : [];
  const degrees = p.map((part) => polynomialDegree(part, variable));
  if (degrees.some((d) => d === null)) return null;
  const d = degrees as number[];
  if (h === "Add" || h === "Subtract" || h === "Negate" || h === "Delimiter") return Math.max(...d);
  if (h === "Multiply" || h === "InvisibleOperator") return d.reduce((a, b) => a + b, 0);
  if (h === "Divide" || h === "Rational") return d[1] === 0 ? d[0]! : null;
  if (h === "Power" && d[1] === 0) {
    const e = evaluate(p[1]!);
    return Number.isInteger(e) && e >= 0 ? d[0]! * e : null;
  }
  if (h === "Square") return d[0]! * 2;
  return null;
}
