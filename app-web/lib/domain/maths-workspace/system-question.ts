import { cleanLatex, containsHead, parseLatex } from "./engine";
import { evaluate, freeSymbols, type Scope } from "./evaluate";
import { readSystem } from "./system";

/** Reading a question about two equations: the equations themselves, the letters it asks for and its answer key. */

/** x = 2½, "(2, −1)", "$x = 4, y = 3$" or "5, 4" as the two letters' values, in alphabetical order when unnamed. */
export function pairValues(text: string, letters: readonly [string, string]): Scope | null {
  const plain = cleanLatex(text.replace(/\$|\\[()[\]]/g, " "))
    .replace(/\\(?:text|mathrm)\{\s*and\s*\}|\\lor|\band\b/gi, ",")
    .replace(/^\s*\(\s*[a-z]\s*,\s*[a-z]\s*\)\s*=/i, "")
    .trim()
    .replace(/^\((.*)\)$/, "$1");
  const parts = plain.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 2) return null;
  const values: Record<string, number> = {};
  for (const [i, part] of parts.entries()) {
    const named = /^([a-z])\s*=\s*(.+)$/i.exec(part);
    const json = parseLatex(named ? named[2]! : part);
    if (json === null || freeSymbols(json).size > 0 || containsHead(json, "Tuple")) return null;
    values[named ? named[1]! : letters[i]!] = evaluate(json);
  }
  return letters.every((l) => Number.isFinite(values[l])) ? values : null;
}

const TERM = String.raw`(?:\d+(?:\.\d+)?\s*)?(?:[a-z](?![a-z]))?`;
const SIDE = String.raw`[-−–]?\s*${TERM}(?:\s*[-+−–]\s*${TERM})*`;
const PLAIN_EQUATION = new RegExp(String.raw`(?<![A-Za-z0-9])${SIDE}\s*=\s*${SIDE}`, "g");

/**
 * The pair of equations a question is about, as one line of LaTeX: from its maths ($…$ and $…$, or one piece holding
 * both), or from plain text ("3x − 5y + 5 = 0 and 4x − 7y + 8 = 0"). Null unless they are two linear equations with
 * one solution.
 */
export function systemStart(text: string, segments: readonly string[]): string | null {
  const maths = segments.filter((s) => !/^\(?\s*[a-z](\s*,\s*[a-z])?\s*\)?$/i.test(s));
  let equations: string[];
  if (maths.length > 0) {
    equations = maths.flatMap((s) =>
      s
        .replace(/\\(?:begin|end)\{(?:cases|aligned|array|align\*?)\}(?:\{[^}]*\})?/g, "")
        .replace(/&/g, "")
        .split(/\\\\|,|;|\\quad|\\(?:text|mathrm)\{\s*and\s*\}/)
        .map((part) => part.trim())
        .filter(Boolean),
    );
  } else {
    // Powers, roots, fractions and brackets in plain text are read badly by a pattern, so those are left out.
    if ((text.match(/=/g) ?? []).length !== 2 || /[²³⁻^√/]|[a-z0-9]\(\s*[-−a-z0-9]*[a-z]/.test(text)) return null;
    equations = [...text.replace(/\s+/g, " ").matchAll(PLAIN_EQUATION)].map((m) => m[0].replace(/[−–]/g, "-").trim());
  }
  if (equations.length !== 2 || !equations.every((e) => (e.match(/=/g) ?? []).length === 1)) return null;
  const start = equations.join(",\\quad ");
  return readSystem(start) ? start : null;
}

/** The letters a question asks for: "find the value of y" is just y; otherwise both. */
export function lettersWanted(text: string, letters: readonly [string, string]): string[] {
  const plain = text.replace(/[$]/g, "");
  const one = /\b(?:values? of|find|for)\s+([a-z])(?![a-z])(?!\s*(?:,|and\b|&|[-+−–]))/i.exec(plain)?.[1];
  return one && letters.includes(one) ? [one] : [...letters];
}
