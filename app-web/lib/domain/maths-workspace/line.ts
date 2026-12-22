import { cleanLatex, containsHead, parseLatex, parseLatexRaw, type MathJson } from "./engine";

/**
 * One line of working, read into something we can check:
 * - equations: one or more `lhs = rhs` joined by "or" (or a comma, or ±), whose solutions are the union of each;
 * - expression: a value, possibly a chain `a = b = c` in an "evaluate" problem.
 */
export interface Equation {
  lhs: MathJson;
  rhs: MathJson;
  /** The two sides exactly as written (brackets kept), for naming a slip. Only on a single equation without ±. */
  raw?: { lhs: MathJson; rhs: MathJson };
}

export type Line =
  | { kind: "equations"; equations: Equation[] }
  /** `raw`: the same parts exactly as written (fractions and brackets kept), for naming a slip. */
  | { kind: "expression"; parts: MathJson[]; raw?: MathJson[] }
  | { kind: "unreadable"; reason: string };

const INEQUALITIES = new Set(["Less", "LessEqual", "Greater", "GreaterEqual", "NotEqual"]);
const LISTS = new Set(["Or", "And", "Tuple", "List", "Sequence", "Delimiter"]);

export const UNREADABLE = "I can't read this line. Check for a missing number or bracket.";
const INEQUALITY = "Inequalities can't be checked here yet. Write an equation or a value.";

/** Replaces the first ± (MathJSON "Measurement") with + and with −, until none is left. */
export function expandPlusMinus(json: MathJson): MathJson[] {
  const path = findPlusMinus(json);
  if (!path) return [json];
  const [a, b] = path.node.slice(1) as [MathJson, MathJson];
  return [
    ...expandPlusMinus(path.replace(["Add", a, b])),
    ...expandPlusMinus(path.replace(["Add", a, ["Negate", b]])),
  ];
}

function findPlusMinus(json: MathJson): { node: MathJson[]; replace: (by: MathJson) => MathJson } | null {
  if (!Array.isArray(json)) return null;
  if (json[0] === "Measurement" && json.length === 3) return { node: json, replace: (by) => by };
  for (let i = 1; i < json.length; i++) {
    const inner = findPlusMinus(json[i]!);
    if (inner) return { node: inner.node, replace: (by) => json.map((part, j) => (j === i ? inner.replace(by) : part)) };
  }
  return null;
}

function head(json: MathJson): string | null {
  return Array.isArray(json) && typeof json[0] === "string" ? json[0] : null;
}

function collect(json: MathJson, into: Equation[]): "ok" | "inequality" | "not-equation" {
  const h = head(json);
  if (h && INEQUALITIES.has(h)) return "inequality";
  if (h === "Equal" && (json as MathJson[]).length === 3) {
    const [, lhs, rhs] = json as [string, MathJson, MathJson];
    for (const l of expandPlusMinus(lhs)) for (const r of expandPlusMinus(rhs)) into.push({ lhs: l, rhs: r });
    return "ok";
  }
  // x ∈ {2, 3}
  if (h === "Element" && head((json as MathJson[])[2]!) === "Set") {
    const [, variable, set] = json as [string, MathJson, MathJson[]];
    set.slice(1).forEach((value) => into.push({ lhs: variable, rhs: value }));
    return "ok";
  }
  if (h && LISTS.has(h)) {
    for (const part of (json as MathJson[]).slice(1)) {
      const result = collect(part, into);
      if (result !== "ok") return result;
    }
    return "ok";
  }
  return "not-equation";
}

export function readLine(latex: string): Line {
  // "= 8" continues the value above it in an "evaluate" problem.
  const text = cleanLatex(latex).replace(/^=+/, "").trim();
  if (!text) return { kind: "unreadable", reason: "This line is empty." };
  const json = parseLatex(text);
  if (json === null) return { kind: "unreadable", reason: UNREADABLE };

  const h = head(json);
  if (h === "Equal" && (json as MathJson[]).length > 3) return expression((json as MathJson[]).slice(1), text);

  const equations: Equation[] = [];
  const result = collect(json, equations);
  if (result === "inequality") return { kind: "unreadable", reason: INEQUALITY };
  if (result === "ok" && equations.length > 0) {
    if (h === "Equal" && equations.length === 1 && !containsHead(json, "Measurement")) {
      const raw = parseLatexRaw(text);
      if (head(raw ?? 0) === "Equal" && (raw as MathJson[]).length === 3) {
        equations[0] = { ...equations[0]!, raw: { lhs: (raw as MathJson[])[1]!, rhs: (raw as MathJson[])[2]! } };
      }
    }
    return { kind: "equations", equations };
  }
  if (h && LISTS.has(h)) return { kind: "unreadable", reason: UNREADABLE };
  return expression([json], text);
}

function expression(parts: MathJson[], text: string): Line {
  const raw = parseLatexRaw(text);
  const rawParts = raw === null ? null : head(raw) === "Equal" ? (raw as MathJson[]).slice(1) : [raw];
  return { kind: "expression", parts, ...(rawParts && rawParts.length === parts.length ? { raw: rawParts } : {}) };
}
