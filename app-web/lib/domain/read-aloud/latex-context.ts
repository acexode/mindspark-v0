import type { Token } from "./latex-tokens";

/** What kind of formula this is, where the same sign has different names. */
export interface Context {
  logic: boolean;
  chemistry: boolean;
  grammar: boolean;
  sets: boolean;
}

export function contextOf(latex: string): Context {
  return {
    logic: /\\(land|lor|neg|lnot|forall|exists|wedge|vee)(?![a-z])|\\phi\s*\\(right)?(to|arrow)\s*\\psi|^\(?[P-Sp-s] ?\\(to|rightarrow) ?[P-Sp-s]\)?$/.test(latex),
    chemistry: /\\(text|mathrm)\{[^}]*[A-Z]|[A-Z][a-z]?_\{?\d/.test(latex),
    grammar: /\\(to|rightarrow)(?![a-z])|→/.test(latex) && /\\mid|\|/.test(latex),
    sets: /\\(cap|cup|in|subset|subseteq|emptyset)(?![a-z])|\\\{|\\mathcal\{P\}|\|[A-Z] ?\\times ?[A-Z]\|/.test(latex),
  };
}

/** Whether a bracket after this name (it opens just before `pos`) holds what the function is of. T(n) and u(x) are; y(x + 1) is a product. */
export function isCall(tokens: Token[], pos: number, name: string): boolean {
  if (/^[fghFGHPQ]$/.test(name)) return true;
  const owner = tokens[pos - 2];
  if (owner?.kind === "cmd" && /^(Theta|Omega)$/.test(owner.name)) return true;
  if (!/^[A-Za-z]$/.test(name) || owner?.kind === "num") return false;
  const [first, second] = [tokens[pos], tokens[pos + 1]];
  const letter = first?.kind === "char" ? first.value : "";
  if (name === "O") return true;
  if (name === "T" && letter === "n") return true;
  if (name === "n" && /^[A-Z]$/.test(letter)) return true;
  return /^[xtnzsk]$/.test(letter) && second?.kind === "char" && second.value === ")";
}

/** How many more upright lines there are before the current bracket or group ends. */
export function barsAhead(tokens: Token[], pos: number): number {
  let depth = 0;
  let count = 0;
  for (let i = pos; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind === "open" || (t.kind === "char" && /[([]/.test(t.value))) depth++;
    else if (t.kind === "close" || (t.kind === "char" && /[)\]]/.test(t.value))) depth--;
    else if (t.kind === "bar" && depth === 0) count++;
    if (depth < 0) break;
  }
  return count;
}

/** What to say where |…| opens and closes. |A| alone may be a set, a graph or a determinant, so without a clue it is only described. */
export function barName(tokens: Token[], pos: number, inSets: boolean): [open: string, close: string] {
  const [first, second] = [tokens[pos], tokens[pos + 1]];
  if (first?.kind === "cmd" && /^(vec|mathbf|overrightarrow|boldsymbol)$/.test(first.name)) return ["the magnitude of", ""];
  const isCapital = (first?.kind === "char" && /[A-Z]/.test(first.value)) || (first?.kind === "cmd" && first.name === "mathcal");
  if (isCapital && inSets) return ["the size of", ""];
  if (isCapital && second?.kind === "bar") return ["vertical bar", "vertical bar"];
  return ["the absolute value of", ""];
}

/** Whether the mark at `at` comes after something that has just closed: (x)², |x|², but not the empty {} of {}⁵C₂. */
export function followsClosing(tokens: Token[], at: number): boolean {
  const last = tokens[at - 1];
  if (last?.kind === "close") return tokens[at - 2]?.kind !== "open";
  return last?.kind === "bar" || (last?.kind === "char" && /[)\]]/.test(last.value)) || (last?.kind === "cmd" && last.name === "}");
}
