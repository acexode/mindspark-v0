import { ComputeEngine } from "@cortex-js/compute-engine";

/**
 * The one Compute Engine in the process, made on first use. It parses LaTeX into MathJSON and solves equations;
 * numbers are worked out by our own evaluator (evaluate.ts), which is faster and never guesses.
 */
let engine: ComputeEngine | null = null;

function ce(): ComputeEngine {
  engine ??= new ComputeEngine();
  return engine;
}

/** MathJSON as Compute Engine writes it: numbers, symbol names, strings, `{ num }` objects and `[head, ...args]`. */
export type MathJson = number | string | { num: string } | { sym: string } | { str: string } | MathJson[];

/** LaTeX to canonical MathJSON, or null when it cannot be read. A parse error shows up as an `Error` node. */
export function parseLatex(latex: string): MathJson | null {
  const cleaned = cleanLatex(latex);
  if (!cleaned) return null;
  try {
    const json = ce().parse(cleaned).json as MathJson;
    return containsHead(json, "Error") ? null : json;
  } catch {
    return null;
  }
}

/** LaTeX to MathJSON exactly as written (no arithmetic done), to judge the form of an answer. */
export function parseLatexRaw(latex: string): MathJson | null {
  const cleaned = cleanLatex(latex);
  if (!cleaned) return null;
  try {
    const json = ce().parse(cleaned, { form: "raw" }).json as MathJson;
    return containsHead(json, "Error") ? null : json;
  } catch {
    return null;
  }
}

/** Real roots Compute Engine finds for `lhs = rhs` in one unknown, as MathJSON; null when it cannot solve it. */
export function solveWithEngine(lhs: MathJson, rhs: MathJson, variable: string): MathJson[] | null {
  try {
    const roots = ce().box(["Equal", lhs, rhs] as never).solve([variable]);
    if (!Array.isArray(roots)) return null;
    return (roots as unknown as ReadonlyArray<{ json: unknown }>).map((root) => root.json as MathJson);
  } catch {
    return null;
  }
}

/** The LaTeX of a MathJSON node, for hints that name a term; kept as written unless `canonical`. */
export function toLatex(json: MathJson, canonical = false): string {
  try {
    return ce().box(json as never, { form: canonical ? "canonical" : "raw" }).latex;
  } catch {
    return "";
  }
}

/**
 * What students and the maths keyboard type that the parser reads differently: unicode minus and times signs,
 * MathLive's placeholders and spacing commands, and words written for "or".
 */
export function cleanLatex(latex: string): string {
  return unicodeToLatex(latex)
    .replace(/\\placeholder\{[^}]*\}/g, "")
    .replace(/[−–]/g, "-")
    .replace(/×/g, "\\times ")
    .replace(/÷/g, "\\div ")
    .replace(/\\(?:left|right)(?=[()[\]|.])/g, "")
    .replace(/\\(?:,|;|:|!|quad|qquad)/g, " ")
    .replace(/\\(?:mathrm|text|textrm|operatorname)\{\s*(or|and)\s*\}/gi, "\\lor ")
    .replace(/\\(?:mathrm|text|textrm)\{\s*\}/g, "")
    .replace(/\\ /g, " ")
    .trim();
}

export function containsHead(json: MathJson, head: string): boolean {
  if (!Array.isArray(json)) return false;
  return json[0] === head || json.some((part) => containsHead(part, head));
}

/** Plain-text maths from older past papers: x² − 5x, √(3), √y, ½. */
export function unicodeToLatex(text: string): string {
  return text
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (run) => {
      const index = [...run].map((c) => (c === "⁻" ? "-" : "⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(c))).join("");
      return index.length === 1 ? `^${index}` : `^{${index}}`;
    })
    .replace(/√\(([^()]+)\)/g, "\\sqrt{$1}")
    .replace(/√([A-Za-z0-9]+)/g, "\\sqrt{$1}")
    .replace(/[½⅓⅔¼¾]/g, (c) => `\\frac{${{ "½": "1}{2", "⅓": "1}{3", "⅔": "2}{3", "¼": "1}{4", "¾": "3}{4" }[c]}}`)
    .replace(/±/g, "\\pm ");
}
