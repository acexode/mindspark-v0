import type { Token } from "./types";

/** A key on the pad. `face` is what is printed on it, `name` what it is called (and what a screen reader says). */
export interface Key {
  face: string;
  name: string;
  types?: Token[];
  does?: "equals" | "back" | "clear" | "answer" | "second" | "negate";
  kind: "digit" | "fn" | "sign" | "equals";
  /** What the key types after 2nd. */
  second?: { face: string; name: string; types: Token[] };
}

const fn = (face: string, name: string, types: Token[], second?: Key["second"]): Key => ({ face, name, types, kind: "fn", second });
const digit = (d: string, name = d): Key => ({ face: d, name, types: [d], kind: "digit" });
const sign = (s: string, name: string): Key => ({ face: s, name, types: [s], kind: "sign" });

const SECOND: Key = { face: "2nd", name: "Second functions", does: "second", kind: "fn" };
const CLEAR: Key = { face: "C", name: "Clear", does: "clear", kind: "fn" };
const BACK: Key = { face: "⌫", name: "Delete", does: "back", kind: "fn" };
const EQUALS: Key = { face: "=", name: "Equals", does: "equals", kind: "equals" };
const PI = fn("π", "pi", ["π"], { face: "e", name: "e", types: ["e"] });
const SIN = fn("sin", "sine", ["sin"], { face: "sin⁻¹", name: "inverse sine", types: ["sin⁻¹"] });
const COS = fn("cos", "cosine", ["cos"], { face: "cos⁻¹", name: "inverse cosine", types: ["cos⁻¹"] });
const TAN = fn("tan", "tangent", ["tan"], { face: "tan⁻¹", name: "inverse tangent", types: ["tan⁻¹"] });
const SQUARED = fn("x²", "squared", ["²"], { face: "x³", name: "cubed", types: ["³"] });
const ROOT = fn("√", "square root", ["√"], { face: "∛", name: "cube root", types: ["∛"] });
const POWER = fn("xʸ", "to the power", ["^"], { face: "ʸ√x", name: "y-th root", types: ["root"] });
const LOG = fn("log", "log to base 10", ["log"], { face: "10ˣ", name: "10 to the power", types: ["ten", "^"] });
const LN = fn("ln", "natural log", ["ln"], { face: "eˣ", name: "e to the power", types: ["e", "^"] });
const OPEN = fn("(", "open bracket", ["("]);
const CLOSE = fn(")", "close bracket", [")"]);
const PER_CENT = fn("%", "per cent", ["%"]);
const [PLUS, MINUS, TIMES, DIVIDE] = [sign("+", "plus"), sign("−", "minus"), sign("×", "times"), sign("÷", "divided by")];
const POINT = digit(".", "point");

/** Four to a row, as on any simple calculator. */
export const STANDARD_KEYS: Key[] = [
  OPEN, CLOSE, CLEAR, BACK,
  { ...SQUARED, second: undefined }, { ...ROOT, second: undefined }, PER_CENT, DIVIDE,
  digit("7"), digit("8"), digit("9"), TIMES,
  digit("4"), digit("5"), digit("6"), MINUS,
  digit("1"), digit("2"), digit("3"), PLUS,
  { face: "±", name: "Change the sign", does: "negate", kind: "digit" }, digit("0"), POINT, EQUALS,
];
/** Five to a row: functions down the left and along the top, signs down the right. */
export const SCIENTIFIC_KEYS: Key[] = [
  SECOND, PI, PER_CENT, CLEAR, BACK,
  SIN, COS, TAN, OPEN, CLOSE,
  SQUARED,
  fn("x⁻¹", "one over", ["⁻¹"], { face: "n!", name: "factorial", types: ["!"] }),
  fn("nCr", "combinations", ["C"], { face: "nPr", name: "permutations", types: ["P"] }),
  fn("×10ˣ", "times 10 to the power", ["E"]),
  DIVIDE,
  ROOT, digit("7"), digit("8"), digit("9"), TIMES,
  POWER, digit("4"), digit("5"), digit("6"), MINUS,
  LOG, digit("1"), digit("2"), digit("3"), PLUS,
  LN, { face: "Ans", name: "Last answer", does: "answer", kind: "fn" }, digit("0"), POINT, EQUALS,
];
/** Six to a row, for a curve's rule: x and y, and the signs of an equation or an inequality, in place of what a graph has no use for. */
export const GRAPH_KEYS: Key[] = [
  SECOND, SIN, COS, TAN, CLEAR, BACK,
  fn("x", "x", ["x"]), fn("y", "y", ["y"]), SQUARED, POWER, ROOT, DIVIDE,
  sign("<", "less than"), sign(">", "greater than"), digit("7"), digit("8"), digit("9"), TIMES,
  sign("≤", "less than or equal to"), sign("≥", "greater than or equal to"), digit("4"), digit("5"), digit("6"), MINUS,
  OPEN, CLOSE, digit("1"), digit("2"), digit("3"), PLUS,
  PI, LOG, sign("=", "is equal to"), digit("0"), POINT,
  { face: "Draw", name: "Draw and fit the window", does: "equals", kind: "equals" },
];
export const MEMORY_KEYS = [
  { key: "MC", name: "Clear the memory", needs: true },
  { key: "MR", name: "Bring back what is in the memory", needs: true },
  { key: "M+", name: "Add the answer to the memory", needs: false },
  { key: "M−", name: "Take the answer from the memory", needs: false },
  { key: "MS", name: "Keep the answer in the memory", needs: false },
] as const;

/** What a token looks like on the line. */
const FACES: Record<string, string> = { E: "×10", ten: "10", root: "√", C: "C", P: "P" };
export const faceOf = (t: Token) => (typeof t === "object" ? t.label : (FACES[t] ?? t));

const SPOKEN: Record<string, string> = {
  "+": "plus", "−": "minus", "×": "times", "÷": "divided by", "^": "to the power", root: "root of", "(": "open bracket", ")": "close bracket",
  "²": "squared", "³": "cubed", "⁻¹": "to the power minus 1", "!": "factorial", "%": "per cent", π: "pi", ten: "10", E: "times 10 to the power",
  "=": "equals", "<": "is less than", "≤": "is less than or equal to", ">": "is greater than", "≥": "is greater than or equal to",
  sin: "sine", cos: "cosine", tan: "tangent", "sin⁻¹": "inverse sine", "cos⁻¹": "inverse cosine", "tan⁻¹": "inverse tangent",
  "√": "the square root of", "∛": "the cube root of", C: "choose", P: "permute", ".": ".",
};
/** The sum in words, for a screen reader. Digits stay together: "12.5", not "1 2 point 5". */
export const inWords = (tokens: Token[]) =>
  tokens
    .map((t) => (typeof t === "object" ? (t.label === "M" ? " memory " : " last answer ") : /^[\d.]$/.test(t) ? t : ` ${SPOKEN[t] ?? t} `))
    .join("")
    .replace(/\s+/g, " ")
    .trim();

/** What each key of a keyboard types. */
export const KEYBOARD: Record<string, Token[]> = {
  ...Object.fromEntries([..."0123456789."].map((d) => [d, [d]])),
  ",": ["."], "+": ["+"], "-": ["−"], "*": ["×"], x: ["×"], "/": ["÷"], "^": ["^"], "(": ["("], ")": [")"], "!": ["!"], "%": ["%"],
};
/** What a graph's line takes as well. */
export const GRAPH_KEYBOARD: Record<string, Token[]> = { x: ["x"], y: ["y"], "=": ["="], "<": ["<"], ">": [">"], "≤": ["≤"], "≥": ["≥"] };
/** Names a student may spell out. The whole word is typed before anything appears. */
const WORDS: Record<string, Token[]> = {
  sin: ["sin"], cos: ["cos"], tan: ["tan"], asin: ["sin⁻¹"], acos: ["cos⁻¹"], atan: ["tan⁻¹"], log: ["log"], ln: ["ln"], sqrt: ["√"], cbrt: ["∛"], pi: ["π"], e: ["e"],
};
/** Adds a letter to what has been spelled so far. `types` is set when that finishes a name. */
export function spell(sofar: string, letter: string): { word: string; types?: Token[] } {
  const starts = (w: string) => Object.keys(WORDS).some((name) => name.startsWith(w));
  const word = starts(sofar + letter) ? sofar + letter : starts(letter) ? letter : "";
  return word in WORDS ? { word: "", types: WORDS[word] } : { word };
}
