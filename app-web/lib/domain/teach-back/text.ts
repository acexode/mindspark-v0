/**
 * Text matching for the Teach Me Back quick check. Deliberately simple and generous: lower case, punctuation
 * ignored, simple word endings ignored, and maths symbols kept as their own tokens so "b^2-4ac" and "b² − 4ac"
 * read the same. The one thing it is strict about is negation: "not chlorophyll" does not count as chlorophyll.
 */

/** Marks the end of a sentence or clause in a token list; negation never reaches across one. */
export const BREAK = "|";

const NEGATORS = new Set([
  "not", "no", "never", "without", "nor", "neither", "none", "cannot", "cant", "dont", "doesnt", "didnt",
  "isnt", "arent", "wasnt", "werent", "wont", "shouldnt", "mustnt", "neednt",
]);
/** "not only", "not just": the next words are affirmed, not denied. */
const NEGATION_RELEASES = new Set(["only", "just", "merely"]);
/** How many words after a negator are still under it. */
export const NEGATION_WINDOW = 3;

const CHAR_MAP: Record<string, string> = {
  "²": "^2", "³": "^3", "−": "-", "–": "-", "—": " ", "×": "*", "÷": "/", "·": "*", "≤": "<=", "≥": ">=", "√": " sqrt ",
  "π": " pi ", "θ": " theta ", "α": " alpha ", "β": " beta ", "°": " degrees ", "±": " +- ",
};

/** Lower case, symbols spelled out, LaTeX commands reduced to their names, apostrophes dropped. */
export function normalise(text: string): string {
  // Symbols first: NFKC would turn "²" into a bare "2".
  let out = text.replace(/[²³−–—×÷·≤≥√πθαβ°±]/g, (c) => CHAR_MAP[c] ?? c);
  out = out.normalize("NFKC").toLowerCase();
  out = out.replace(/\$/g, " ").replace(/\\(?:left|right)\b/g, " ").replace(/\\([a-z]+)/g, " $1 ").replace(/[{}]/g, " ");
  out = out.replace(/['’‘`]/g, "");
  return out;
}

const TOKEN = /\d+\.\d+|[a-z0-9]+|[=+\-*/^<>]|[.!?;:,\n]/g;
const PUNCTUATION = /^[.!?;:,\n]$/;

/** Words, numbers and maths symbols, with sentence and clause breaks as `BREAK`. */
export function tokenise(text: string): string[] {
  const tokens: string[] = [];
  for (const match of normalise(text).matchAll(TOKEN)) {
    const token = match[0];
    if (PUNCTUATION.test(token)) {
      if (tokens.length > 0 && tokens[tokens.length - 1] !== BREAK) tokens.push(BREAK);
    } else tokens.push(token);
  }
  return tokens;
}

/** A very small stemmer: enough that balance, balances, balanced and balancing all agree. */
export function stem(word: string): string {
  if (!/^[a-z]+$/.test(word) || word.length <= 3) return word;
  for (const suffix of ["ing", "ed", "es", "s", "e"]) {
    if (suffix === "s" && word.endsWith("ss")) continue;
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) return word.slice(0, -suffix.length);
  }
  return word;
}

/** A phrase or answer prepared for matching: stemmed tokens with clause breaks kept. */
export function prepare(text: string): string[] {
  return tokenise(text).map(stem);
}

/** True when the token at `index` sits within the window after a negator in the same clause. */
export function isNegated(tokens: readonly string[], index: number): boolean {
  for (let i = index - 1; i >= 0 && i >= index - NEGATION_WINDOW; i--) {
    const token = tokens[i]!;
    if (token === BREAK) return false;
    // "not only X but also Y" affirms X; "not only one side" still denies "only one side".
    if (NEGATORS.has(token)) return !(i + 1 < index && NEGATION_RELEASES.has(tokens[i + 1] ?? ""));
  }
  return false;
}

function sequenceAt(haystack: readonly string[], needle: readonly string[], at: number): boolean {
  for (let j = 0; j < needle.length; j++) if (haystack[at + j] !== needle[j]) return false;
  return true;
}

/**
 * Where an (already prepared) phrase appears in the answer, ignoring negated occurrences.
 * Returns the token index of the first affirmed occurrence, or -1.
 */
export function findPhrase(answer: readonly string[], phrase: readonly string[]): number {
  const words = phrase.filter((t) => t !== BREAK);
  if (words.length === 0) return -1;
  for (let i = 0; i + words.length <= answer.length; i++) {
    if (sequenceAt(answer, words, i) && !isNegated(answer, i)) return i;
  }
  return -1;
}

/** Plain-text check that a model's quote really comes from the student's answer (case, spacing and punctuation aside). */
export function quoteAppears(answer: string, quote: string | undefined | null): boolean {
  if (!quote) return false;
  const q = tokenise(quote).filter((t) => t !== BREAK);
  if (q.length === 0) return false;
  const a = tokenise(answer).filter((t) => t !== BREAK);
  for (let i = 0; i + q.length <= a.length; i++) if (sequenceAt(a, q, i)) return true;
  return false;
}

/** Words in an answer, for the "write a little more" threshold. */
export function wordCount(text: string): number {
  return tokenise(text).filter((t) => /[a-z0-9]/.test(t)).length;
}
